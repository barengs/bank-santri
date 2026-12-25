<?php

namespace App\Http\Middleware;

use App\Models\ActivityLog;
use App\Support\AuditContext;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Spatie\Activitylog\Facades\LogBatch;
use Symfony\Component\HttpFoundation\Response;

class AuditTrailMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($this->shouldSkip($request)) {
            return $next($request);
        }

        AuditContext::startFromRequest($request);
        LogBatch::startBatch();
        $batchUuid = LogBatch::getUuid();
        $userBefore = $this->resolveApiUser();

        try {
            $response = $next($request);

            try {
                $this->recordAudit($request, $response, $batchUuid, $userBefore);
            } catch (\Throwable $e) {
                Log::warning('AuditTrailMiddleware error: ' . $e->getMessage());
            }

            return $response;
        } finally {
            if (LogBatch::isOpen()) {
                LogBatch::endBatch();
            }
            AuditContext::clear();
        }
    }

    private function shouldSkip(Request $request): bool
    {
        $method = strtoupper($request->getMethod());
        if ($method === 'OPTIONS') {
            return true;
        }

        if ($method === 'GET') {
            if (
                $request->is('api/security/activity-logs')
                || $request->is('api/security/activity-logs/*')
                || $request->is('api/sidebar')
                || $request->is('api/koperasi/student-photo/*')
            ) {
                return true;
            }
        }

        return false;
    }

    private function recordAudit(Request $request, Response $response, ?string $batchUuid, $userBefore): void
    {
        $statusCode = $response->getStatusCode();
        $status = $statusCode >= 500 ? 'error' : ($statusCode >= 400 ? 'failed' : 'success');
        $method = strtoupper($request->getMethod());
        $causer = $this->resolveApiUser() ?? $userBefore;

        $batchLogsCount = 0;

        if ($batchUuid) {
            if (ActivityLog::hasHttpContextColumns()) {
                ActivityLog::where('batch_uuid', $batchUuid)
                    ->whereNull('status_code')
                    ->update([
                        'status_code' => $statusCode,
                        'status'      => $status,
                    ]);
            }

            if ($causer) {
                ActivityLog::where('batch_uuid', $batchUuid)
                    ->whereNull('causer_id')
                    ->update([
                        'causer_type' => $causer->getMorphClass(),
                        'causer_id'   => (string) $causer->getKey(),
                    ]);
            }

            $batchLogsCount = ActivityLog::where('batch_uuid', $batchUuid)->count();
        }

        // Skip duplicate log if AuthController already logged explicitly
        if (AuditContext::isAuthLogged()) {
            return;
        }

        // Skip request-level log for successful mutating requests that already recorded model/explicit logs
        $isMutating = in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true);
        if ($isMutating && $statusCode < 400 && $batchLogsCount > 0) {
            return;
        }

        $path = '/' . ltrim($request->path(), '/');
        $logName = $this->inferLogName($path);
        $event = $this->inferEvent($path, $method);
        $description = $this->buildDescription($event, $method, $path, $statusCode);

        $properties = [];

        $query = $request->query();
        if (!empty($query)) {
            $properties['query'] = AuditContext::sanitizePayload($query);
        }

        if ($isMutating) {
            $input = $request->except(['_method', 'koperasi_merchant']);
            if (!empty($input)) {
                $properties['input'] = AuditContext::sanitizePayload($input);
            }
        }

        if ($statusCode >= 400) {
            $responseData = $this->extractJsonResponse($response);
            if (is_array($responseData)) {
                if (isset($responseData['message']) && is_string($responseData['message'])) {
                    $properties['response_message'] = Str::limit($responseData['message'], 500, '');
                }
                if (isset($responseData['errors']) && is_array($responseData['errors'])) {
                    $properties['validation_errors'] = AuditContext::sanitizePayload($responseData['errors']);
                }
            }
        }

        $logger = activity($logName)->event($event);

        if ($causer) {
            $logger->causedBy($causer);
        }

        $logger->withProperties($properties)
            ->tap(function (ActivityLog $activity) use ($method, $statusCode, $status) {
                $activity->http_method = $method;
                $activity->status_code = $statusCode;
                $activity->status      = $status;
            })
            ->log($description);
    }

    private function resolveApiUser()
    {
        try {
            return auth('api')->user();
        } catch (\Throwable $e) {
            return null;
        }
    }

    private function extractJsonResponse(Response $response): ?array
    {
        if ($response instanceof JsonResponse) {
            return $response->getData(true);
        }

        $contentType = (string) $response->headers->get('Content-Type', '');
        if (!str_contains(strtolower($contentType), 'application/json')) {
            return null;
        }

        $content = $response->getContent();
        if (!$content) {
            return null;
        }

        $decoded = json_decode($content, true);
        return is_array($decoded) ? $decoded : null;
    }

    private function inferLogName(string $path): string
    {
        return match (true) {
            str_starts_with($path, '/api/auth') => 'auth',
            str_starts_with($path, '/api/master/payment-package') => 'payment_package',
            str_starts_with($path, '/api/master/user') => 'user_management',
            str_starts_with($path, '/api/master/setting') => 'setting',
            str_starts_with($path, '/api/master') => 'master_data',
            str_starts_with($path, '/api/main/dashboard') => 'dashboard',
            str_starts_with($path, '/api/main/account') => 'account',
            str_starts_with($path, '/api/main/transaction') => 'transaction',
            str_starts_with($path, '/api/main/top-up') => 'top_up',
            str_starts_with($path, '/api/main/payment') => 'payment',
            str_starts_with($path, '/api/main/bills') => 'bill',
            str_starts_with($path, '/api/main/report') => 'report',
            str_starts_with($path, '/api/reports') => 'report',
            str_starts_with($path, '/api/main/koperasi') => 'koperasi',
            str_starts_with($path, '/api/koperasi') => 'koperasi',
            str_starts_with($path, '/api/security') => 'security',
            str_starts_with($path, '/api/internal') => 'internal_api',
            default => 'http_request',
        };
    }

    private function inferEvent(string $path, string $method): string
    {
        $lower = strtolower($path);

        return match (true) {
            str_contains($lower, '/export') => 'export',
            str_contains($lower, '/print') => 'print',
            str_contains($lower, '/backup') => 'backup',
            str_contains($lower, '/template') || str_contains($lower, '/download') => 'download',
            str_contains($lower, '/import') => 'import',
            str_contains($lower, '/reverse') => 'reverse',
            str_contains($lower, '/verify') => 'verify',
            str_contains($lower, '/reject') => 'reject',
            str_contains($lower, '/activate') => 'activate',
            str_contains($lower, '/rotate') => 'rotate_key',
            str_contains($lower, '/sync-') => 'sync',
            $method === 'GET' => 'viewed',
            $method === 'POST' => 'created',
            $method === 'PUT', $method === 'PATCH' => 'updated',
            $method === 'DELETE' => 'deleted',
            default => strtolower($method),
        };
    }

    private function buildDescription(string $event, string $method, string $path, int $statusCode): string
    {
        if ($statusCode >= 400) {
            return "Gagal {$method} {$path} ({$statusCode})";
        }

        return match ($event) {
            'export'     => "Export {$path}",
            'print'      => "Cetak {$path}",
            'backup'     => "Backup {$path}",
            'download'   => "Download {$path}",
            'import'     => "Import {$path}",
            'reverse'    => "Reversal {$path}",
            'verify'     => "Verifikasi {$path}",
            'reject'     => "Penolakan {$path}",
            'activate'   => "Aktivasi {$path}",
            'rotate_key' => "Rotate API Key {$path}",
            'sync'       => "Sinkronisasi {$path}",
            'viewed'     => "Mengakses {$path}",
            default      => "{$method} {$path}",
        };
    }
}
