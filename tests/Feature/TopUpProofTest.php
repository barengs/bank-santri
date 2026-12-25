<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Product;
use App\Models\TopUpRequest;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class TopUpProofTest extends TestCase
{
    use DatabaseMigrations;

    protected User $user;
    protected Account $account;
    protected string $internalKey = 'test-internal-key-2026';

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

        config()->set('services.smpt.internal_key', $this->internalKey);
        Storage::fake('public');
        Storage::fake('local');

        $this->user = User::factory()->create();

        $product = Product::create([
            'product_code' => 'KBR',
            'product_name' => 'Kubar',
            'product_type' => 'Tabungan',
            'opening_fee' => 0,
            'minimum_balance' => 0,
            'is_active' => true,
        ]);

        $this->account = Account::create([
            'account_number' => '14470099',
            'customer_id' => 99,
            'customer_name' => 'Ahmad Fulan',
            'product_id' => $product->id,
            'balance' => 0,
            'status' => 'AKTIF',
            'open_date' => '2026-12-01',
        ]);
    }

    private function tinyPngContent(): string
    {
        return base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
        );
    }

    private function tinyPdfContent(): string
    {
        return "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n";
    }

    private function jwtToken(): string
    {
        return JWTAuth::fromUser($this->user);
    }

    public function test_internal_upload_stores_proof_and_student_id_and_returns_proof_url(): void
    {
        $png = $this->tinyPngContent();
        $file = UploadedFile::fake()->createWithContent('bukti-transfer.png', $png);

        $response = $this->withHeaders([
            'X-Internal-Key' => $this->internalKey,
            'Accept' => 'application/json',
        ])->post('/api/internal/top-up/bank-transfer', [
            'account_number' => $this->account->account_number,
            'student_id' => 99,
            'amount' => 150000,
            'notes' => 'Transfer dari BSI a.n. Wali',
            'requested_by_type' => 'wali',
            'payment_proof' => $file,
        ]);

        $response->assertStatus(201);

        $data = $response->json('data');
        $this->assertNotEmpty($data['payment_proof']);
        $this->assertEquals(99, $data['student_id']);
        $this->assertEquals("/api/main/top-up/{$data['id']}/proof", $data['payment_proof_url']);
        Storage::disk('public')->assertExists($data['payment_proof']);

        $token = $this->jwtToken();

        // Index returns payment_proof_url and supports search filter
        $listRes = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/main/top-up?status=waiting_verification&search=Fulan');

        $listRes->assertStatus(200);
        $items = $listRes->json('data.data');
        $this->assertCount(1, $items);
        $this->assertEquals("/api/main/top-up/{$data['id']}/proof", $items[0]['payment_proof_url']);

        $emptyListRes = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/main/top-up?status=waiting_verification&search=TidakAdaNamaIni');

        $emptyListRes->assertStatus(200);
        $this->assertCount(0, $emptyListRes->json('data.data'));
    }

    public function test_proof_endpoint_streams_image_with_bearer_and_query_token_and_rejects_guest(): void
    {
        $png = $this->tinyPngContent();
        Storage::disk('public')->put('top-up-proofs/sample.png', $png);

        $topUp = TopUpRequest::create([
            'account_number' => $this->account->account_number,
            'student_id' => 99,
            'amount' => 50000,
            'channel' => 'bank_transfer',
            'status' => 'waiting_verification',
            'payment_ref' => 'TRF-TEST-001',
            'payment_proof' => 'top-up-proofs/sample.png',
        ]);

        // Unauthenticated -> 401
        $this->getJson("/api/main/top-up/{$topUp->id}/proof")->assertStatus(401);

        $token = $this->jwtToken();

        // Bearer header -> 200 image/*
        $bearerRes = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->get("/api/main/top-up/{$topUp->id}/proof");

        $bearerRes->assertStatus(200);
        $this->assertStringStartsWith('image/', (string) $bearerRes->headers->get('Content-Type'));
        $this->assertSame($png, file_get_contents($bearerRes->baseResponse->getFile()->getPathname()));

        // Query ?token= -> 200 image/*
        $queryRes = $this->get("/api/main/top-up/{$topUp->id}/proof?token={$token}");
        $queryRes->assertStatus(200);
        $this->assertStringStartsWith('image/', (string) $queryRes->headers->get('Content-Type'));
    }

    public function test_proof_endpoint_streams_pdf_upload(): void
    {
        $pdf = $this->tinyPdfContent();
        $file = UploadedFile::fake()->createWithContent('bukti.pdf', $pdf);

        $uploadRes = $this->withHeaders([
            'X-Internal-Key' => $this->internalKey,
            'Accept' => 'application/json',
        ])->post('/api/internal/top-up/bank-transfer', [
            'account_number' => $this->account->account_number,
            'student_id' => 99,
            'amount' => 200000,
            'payment_proof' => $file,
        ]);

        $uploadRes->assertStatus(201);
        $id = $uploadRes->json('data.id');

        $token = $this->jwtToken();
        $proofRes = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->get("/api/main/top-up/{$id}/proof");

        $proofRes->assertStatus(200);
        $this->assertStringContainsString('application/pdf', (string) $proofRes->headers->get('Content-Type'));
        $this->assertSame($pdf, file_get_contents($proofRes->baseResponse->getFile()->getPathname()));
    }

    public function test_proof_endpoint_handles_storage_prefix_local_fallback_traversal_and_missing_file(): void
    {
        $png = $this->tinyPngContent();
        Storage::disk('public')->put('top-up-proofs/prefixed.png', $png);
        Storage::disk('local')->put('top-up-proofs/local-only.png', $png);

        $token = $this->jwtToken();

        $prefixed = TopUpRequest::create([
            'account_number' => $this->account->account_number,
            'amount' => 50000,
            'channel' => 'bank_transfer',
            'status' => 'waiting_verification',
            'payment_ref' => 'TRF-PREFIX',
            'payment_proof' => '/storage/top-up-proofs/prefixed.png',
        ]);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->get("/api/main/top-up/{$prefixed->id}/proof")
            ->assertStatus(200);

        $localOnly = TopUpRequest::create([
            'account_number' => $this->account->account_number,
            'amount' => 50000,
            'channel' => 'bank_transfer',
            'status' => 'waiting_verification',
            'payment_ref' => 'TRF-LOCAL',
            'payment_proof' => 'top-up-proofs/local-only.png',
        ]);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->get("/api/main/top-up/{$localOnly->id}/proof")
            ->assertStatus(200);

        $traversal = TopUpRequest::create([
            'account_number' => $this->account->account_number,
            'amount' => 50000,
            'channel' => 'bank_transfer',
            'status' => 'waiting_verification',
            'payment_ref' => 'TRF-TRAV',
            'payment_proof' => '../../.env',
        ]);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->get("/api/main/top-up/{$traversal->id}/proof")
            ->assertStatus(404);

        $missing = TopUpRequest::create([
            'account_number' => $this->account->account_number,
            'amount' => 50000,
            'channel' => 'bank_transfer',
            'status' => 'waiting_verification',
            'payment_ref' => 'TRF-MISS',
            'payment_proof' => 'top-up-proofs/does-not-exist.png',
        ]);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->get("/api/main/top-up/{$missing->id}/proof")
            ->assertStatus(404);
    }
}
