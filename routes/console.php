<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

\Illuminate\Support\Facades\Schedule::command('bills:generate')->monthlyOn(1, '00:10');
\Illuminate\Support\Facades\Schedule::command('bills:mark-overdue')->dailyAt('00:05');

