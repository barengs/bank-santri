<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use Illuminate\Http\Request;

class ActivityLogController extends Controller
{
    public function index(Request $request)
    {
        $query = ActivityLog::with('causer')
            ->orderBy('created_at', 'desc')
            ->orderBy('id', 'desc');

        if ($request->filled('log_name')) {
            $query->where('log_name', $request->string('log_name')->toString());
        }

        if ($request->filled('http_method')) {
            $query->where('http_method', strtoupper($request->string('http_method')->toString()));
        }

        if ($request->filled('status')) {
            $query->where('status', strtolower($request->string('status')->toString()));
        }

        if ($request->filled('status_code')) {
            $query->where('status_code', (int) $request->input('status_code'));
        }

        if ($request->filled('event')) {
            $query->where('event', $request->string('event')->toString());
        }

        if ($request->filled('causer_id')) {
            $query->where('causer_id', (string) $request->input('causer_id'));
        }

        $startDate = $request->input('start_date');
        $endDate = $request->input('end_date');

        if ($startDate && $endDate && $startDate > $endDate) {
            [$startDate, $endDate] = [$endDate, $startDate];
        }

        if ($startDate) {
            $query->whereDate('created_at', '>=', $startDate);
        }

        if ($endDate) {
            $query->whereDate('created_at', '<=', $endDate);
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $query->where(function ($q) use ($search) {
                $q->where('description', 'like', "%{$search}%")
                    ->orWhere('url', 'like', "%{$search}%")
                    ->orWhere('log_name', 'like', "%{$search}%")
                    ->orWhere('event', 'like', "%{$search}%")
                    ->orWhere('http_method', 'like', "%{$search}%")
                    ->orWhere('ip_address', 'like', "%{$search}%")
                    ->orWhere('subject_id', 'like', "%{$search}%")
                    ->orWhere('subject_type', 'like', "%{$search}%")
                    ->orWhere('status_code', 'like', "%{$search}%")
                    ->orWhereHas('causer', function ($cq) use ($search) {
                        $cq->where('name', 'like', "%{$search}%")
                            ->orWhere('email', 'like', "%{$search}%");
                    });
            });
        }

        $summaryBase = (clone $query)->reorder();
        $summary = [
            'total'   => (clone $summaryBase)->count(),
            'success' => (clone $summaryBase)->where('status', 'success')->count(),
            'failed'  => (clone $summaryBase)->where('status', 'failed')->count(),
            'error'   => (clone $summaryBase)->where('status', 'error')->count(),
        ];

        $perPage = (int) $request->input('per_page', 20);
        if ($perPage < 1) {
            $perPage = 20;
        }
        if ($perPage > 100) {
            $perPage = 100;
        }

        $filters = [
            'log_names' => ActivityLog::query()
                ->whereNotNull('log_name')
                ->where('log_name', '!=', '')
                ->distinct()
                ->orderBy('log_name')
                ->pluck('log_name')
                ->values(),
            'events' => ActivityLog::query()
                ->whereNotNull('event')
                ->where('event', '!=', '')
                ->distinct()
                ->orderBy('event')
                ->pluck('event')
                ->values(),
            'methods' => ActivityLog::query()
                ->whereNotNull('http_method')
                ->where('http_method', '!=', '')
                ->distinct()
                ->orderBy('http_method')
                ->pluck('http_method')
                ->values(),
        ];

        return response()->json([
            'status'  => 'success',
            'data'    => $query->paginate($perPage),
            'summary' => $summary,
            'filters' => $filters,
        ]);
    }

    public function show($id)
    {
        $log = ActivityLog::with('causer', 'subject')->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data'   => $log,
        ]);
    }
}
