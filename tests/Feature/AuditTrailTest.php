<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\Product;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class AuditTrailTest extends TestCase
{
    use DatabaseMigrations;

    protected User $user;

    protected function runDatabaseMigrations()
    {
        config()->set('database.connections.sqlite.foreign_key_constraints', false);
        DB::purge('sqlite');

        $this->artisan('migrate:fresh');

        if (DB::getDriverName() === 'sqlite') {
            DB::statement('PRAGMA foreign_keys = ON');
        }
    }

    protected function setUp(): void
    {
        parent::setUp();

        config()->set('jwt.secret', 'test-jwt-secret-key-for-audit-trail-tests-1234567890');

        $this->user = User::factory()->create([
            'name'     => 'Admin Audit',
            'email'    => 'admin.audit@tamjid.or.id',
            'password' => Hash::make('secret12345'),
            'role'     => 'admin',
        ]);

        ActivityLog::query()->delete();
    }

    public function test_login_success_and_failure_are_logged_without_password(): void
    {
        $failRes = $this->postJson('/api/auth/login', [
            'email'    => 'admin.audit@tamjid.or.id',
            'password' => 'wrong-password',
        ]);
        $failRes->assertStatus(401);

        $failLog = ActivityLog::where('log_name', 'auth')
            ->where('event', 'login_failed')
            ->latest('id')
            ->first();

        $this->assertNotNull($failLog);
        $this->assertSame('POST', $failLog->http_method);
        $this->assertSame(401, $failLog->status_code);
        $this->assertSame('failed', $failLog->status);
        $this->assertStringNotContainsString('wrong-password', json_encode($failLog->properties));

        $okRes = $this->postJson('/api/auth/login', [
            'email'    => 'admin.audit@tamjid.or.id',
            'password' => 'secret12345',
        ]);
        $okRes->assertStatus(200);

        $okLog = ActivityLog::where('log_name', 'auth')
            ->where('event', 'login')
            ->latest('id')
            ->first();

        $this->assertNotNull($okLog);
        $this->assertSame('POST', $okLog->http_method);
        $this->assertSame(200, $okLog->status_code);
        $this->assertSame('success', $okLog->status);
        $this->assertSame((string) $this->user->id, (string) $okLog->causer_id);
        $this->assertStringNotContainsString('secret12345', json_encode($okLog->properties));

        // Pastikan tidak ada duplikat request-level log untuk login
        $this->assertSame(2, ActivityLog::where('log_name', 'auth')->count());
    }

    public function test_logout_logs_with_preserved_causer_id(): void
    {
        $token = JWTAuth::fromUser($this->user);

        $res = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->postJson('/api/auth/logout');

        $res->assertStatus(200);

        $logoutLog = ActivityLog::where('log_name', 'auth')
            ->where('event', 'logout')
            ->latest('id')
            ->first();

        $this->assertNotNull($logoutLog);
        $this->assertSame('POST', $logoutLog->http_method);
        $this->assertSame(200, $logoutLog->status_code);
        $this->assertSame('success', $logoutLog->status);
        $this->assertSame((string) $this->user->id, (string) $logoutLog->causer_id);
        $this->assertSame(1, ActivityLog::where('log_name', 'auth')->count());
    }

    public function test_model_crud_changes_record_diffs_method_status_and_causer(): void
    {
        $createRes = $this->actingAs($this->user, 'api')->postJson('/api/master/product', [
            'product_code' => 'AUD',
            'product_name' => 'Tabungan Audit',
            'product_type' => 'Tabungan',
            'opening_fee'  => 0,
            'minimum_balance' => 10000,
            'is_active'    => true,
        ]);
        $createRes->assertStatus(201);
        $productId = $createRes->json('data.id');

        $createLog = ActivityLog::where('subject_type', Product::class)
            ->where('subject_id', (string) $productId)
            ->where('event', 'created')
            ->first();

        $this->assertNotNull($createLog);
        $this->assertSame('POST', $createLog->http_method);
        $this->assertSame(201, $createLog->status_code);
        $this->assertSame('success', $createLog->status);
        $this->assertSame((string) $this->user->id, (string) $createLog->causer_id);
        $this->assertSame('Tabungan Audit', $createLog->properties->get('attributes')['product_name'] ?? null);

        $updateRes = $this->actingAs($this->user, 'api')->putJson("/api/master/product/{$productId}", [
            'product_name' => 'Tabungan Audit Updated',
        ]);
        $updateRes->assertStatus(200);

        $updateLog = ActivityLog::where('subject_type', Product::class)
            ->where('subject_id', (string) $productId)
            ->where('event', 'updated')
            ->first();

        $this->assertNotNull($updateLog);
        $this->assertSame('PUT', $updateLog->http_method);
        $this->assertSame(200, $updateLog->status_code);
        $this->assertSame('success', $updateLog->status);
        $this->assertSame('Tabungan Audit', $updateLog->properties->get('old')['product_name'] ?? null);
        $this->assertSame('Tabungan Audit Updated', $updateLog->properties->get('attributes')['product_name'] ?? null);

        $deleteRes = $this->actingAs($this->user, 'api')->deleteJson("/api/master/product/{$productId}");
        $deleteRes->assertStatus(200);

        $deleteLog = ActivityLog::where('subject_type', Product::class)
            ->where('subject_id', (string) $productId)
            ->where('event', 'deleted')
            ->first();

        $this->assertNotNull($deleteLog);
        $this->assertSame('DELETE', $deleteLog->http_method);
        $this->assertSame(200, $deleteLog->status_code);
        $this->assertSame('success', $deleteLog->status);
    }

    public function test_secret_setting_value_is_redacted_in_activity_log(): void
    {
        $setting = Setting::create([
            'key'       => 'midtrans_server_key',
            'value'     => 'SB-Mid-server-TOPSECRET-123',
            'group'     => 'midtrans',
            'label'     => 'Server Key',
            'is_secret' => true,
        ]);

        $createdLog = ActivityLog::where('subject_type', Setting::class)
            ->where('subject_id', (string) $setting->id)
            ->where('event', 'created')
            ->first();

        $this->assertNotNull($createdLog);
        $this->assertSame('[REDACTED]', $createdLog->properties->get('attributes')['value'] ?? null);

        $setting->update(['value' => 'SB-Mid-server-NEWSECRET-456']);

        $updatedLog = ActivityLog::where('subject_type', Setting::class)
            ->where('subject_id', (string) $setting->id)
            ->where('event', 'updated')
            ->first();

        $this->assertNotNull($updatedLog);
        $this->assertSame('[REDACTED]', $updatedLog->properties->get('old')['value'] ?? null);
        $this->assertSame('[REDACTED]', $updatedLog->properties->get('attributes')['value'] ?? null);
    }

    public function test_get_and_failed_requests_are_logged_with_method_and_status(): void
    {
        $getRes = $this->actingAs($this->user, 'api')->getJson('/api/master/product?search=test');
        $getRes->assertStatus(200);

        $getLog = ActivityLog::where('http_method', 'GET')
            ->where('url', 'like', '/api/master/product%')
            ->latest('id')
            ->first();

        $this->assertNotNull($getLog);
        $this->assertSame(200, $getLog->status_code);
        $this->assertSame('success', $getLog->status);
        $this->assertSame('master_data', $getLog->log_name);
        $this->assertNotEmpty($getLog->ip_address);

        $notFoundRes = $this->actingAs($this->user, 'api')->getJson('/api/master/product/999999');
        $notFoundRes->assertStatus(404);

        $notFoundLog = ActivityLog::where('http_method', 'GET')
            ->where('url', '/api/master/product/999999')
            ->latest('id')
            ->first();

        $this->assertNotNull($notFoundLog);
        $this->assertSame(404, $notFoundLog->status_code);
        $this->assertSame('failed', $notFoundLog->status);
    }

    public function test_activity_logs_endpoint_does_not_self_log_and_supports_filters_and_detail(): void
    {
        $this->actingAs($this->user, 'api')->getJson('/api/master/product')->assertStatus(200);
        $this->actingAs($this->user, 'api')->getJson('/api/master/product/999999')->assertStatus(404);
        $this->postJson('/api/auth/login', [
            'email'    => 'admin.audit@tamjid.or.id',
            'password' => 'wrong',
        ])->assertStatus(401);

        $countBefore = ActivityLog::count();

        $listRes = $this->actingAs($this->user, 'api')->getJson('/api/security/activity-logs');
        $listRes->assertStatus(200)
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('summary.total', $countBefore)
            ->assertJsonPath('summary.success', 1)
            ->assertJsonPath('summary.failed', 2);

        // Tidak boleh mencatat dirinya sendiri
        $this->assertSame($countBefore, ActivityLog::count());

        $failedOnly = $this->actingAs($this->user, 'api')->getJson('/api/security/activity-logs?status=failed&http_method=POST');
        $failedOnly->assertStatus(200)
            ->assertJsonPath('data.total', 1)
            ->assertJsonPath('data.data.0.event', 'login_failed');

        $today = now()->toDateString();
        $dateRes = $this->actingAs($this->user, 'api')->getJson(
            "/api/security/activity-logs?start_date={$today}&end_date={$today}&log_name=master_data&search=999999"
        );
        $dateRes->assertStatus(200)
            ->assertJsonPath('data.total', 1)
            ->assertJsonPath('data.data.0.status_code', 404);

        $logId = $dateRes->json('data.data.0.id');
        $detailRes = $this->actingAs($this->user, 'api')->getJson("/api/security/activity-logs/{$logId}");
        $detailRes->assertStatus(200)
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.id', $logId)
            ->assertJsonPath('data.status_code', 404);

        // Endpoint detail juga tidak boleh self-log
        $this->assertSame($countBefore, ActivityLog::count());
    }
}
