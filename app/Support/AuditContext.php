<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;

class AuditContext
{
    private static bool $active = false;
    private static bool $authLogged = false;
    private static ?string $httpMethod = null;
    private static ?string $url = null;
    private static ?string $ipAddress = null;
    private static ?string $userAgent = null;

    private const SENSITIVE_KEYS = [
        'password',
        'pin',
        'token',
        'secret',
        'api_key',
        'authorization',
        'server_key',
        'client_key',
    ];

    public static function startFromRequest(Request $request): void
    {
        self::$active = true;
        self::$authLogged = false;
        self::$httpMethod = strtoupper($request->getMethod());
        self::$url = self::sanitizeUrl($request);
        self::$ipAddress = $request->ip();
        self::$userAgent = Str::limit((string) $request->userAgent(), 500, '');
    }

    public static function sanitizeUrl(Request $request): string
    {
        $path = '/' . ltrim($request->path(), '/');
        $query = $request->query();

        if (!empty($query) && is_array($query)) {
            $filtered = [];
            foreach ($query as $key => $value) {
                if (self::isSensitiveKey((string) $key)) {
                    continue;
                }
                $filtered[$key] = is_array($value) ? self::sanitizePayload($value) : $value;
            }
            if (!empty($filtered)) {
                $qs = http_build_query($filtered);
                if ($qs !== '') {
                    $path .= '?' . $qs;
                }
            }
        }

        return Str::limit($path, 500, '');
    }

    public static function sanitizePayload(array $data): array
    {
        $sanitized = [];

        foreach ($data as $key => $value) {
            if (self::isSensitiveKey((string) $key)) {
                $sanitized[$key] = '[REDACTED]';
                continue;
            }

            if ($value instanceof UploadedFile) {
                $sanitized[$key] = [
                    'filename' => $value->getClientOriginalName(),
                    'size'     => $value->getSize(),
                    'mime'     => $value->getMimeType(),
                ];
                continue;
            }

            if (is_array($value)) {
                $sanitized[$key] = self::sanitizePayload($value);
                continue;
            }

            if (is_string($value) && strlen($value) > 500) {
                $sanitized[$key] = Str::limit($value, 500, '...[truncated]');
                continue;
            }

            $sanitized[$key] = $value;
        }

        return $sanitized;
    }

    private static function isSensitiveKey(string $key): bool
    {
        $lower = strtolower($key);
        foreach (self::SENSITIVE_KEYS as $needle) {
            if (str_contains($lower, $needle)) {
                return true;
            }
        }

        return false;
    }

    public static function markAuthLogged(): void
    {
        self::$authLogged = true;
    }

    public static function isAuthLogged(): bool
    {
        return self::$authLogged;
    }

    public static function isActive(): bool
    {
        return self::$active;
    }

    public static function get(): array
    {
        return [
            'http_method' => self::$httpMethod,
            'url'         => self::$url,
            'ip_address'  => self::$ipAddress,
            'user_agent'  => self::$userAgent,
        ];
    }

    public static function clear(): void
    {
        self::$active = false;
        self::$authLogged = false;
        self::$httpMethod = null;
        self::$url = null;
        self::$ipAddress = null;
        self::$userAgent = null;
    }
}
