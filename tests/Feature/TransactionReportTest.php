<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\KoperasiTransaction;
use App\Models\Product;
use App\Models\Transaction;
use App\Models\TransactionType;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class TransactionReportTest extends TestCase
{
    use DatabaseMigrations;

    protected User $user;
    protected Product $tibyan;
    protected Product $kubar;
    protected Product $giroInstansi;
    protected TransactionType $coopBuy;
    protected TransactionType $topupType;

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

        $this->user = User::factory()->create();

        $this->tibyan = Product::create([
            'product_code' => 'TBY',
            'product_name' => 'Tibyan',
            'product_type' => 'Tabungan',
            'opening_fee' => 0,
            'minimum_balance' => 0,
            'is_active' => true,
        ]);

        $this->kubar = Product::create([
            'product_code' => 'KBR',
            'product_name' => 'Kubar',
            'product_type' => 'Tabungan',
            'opening_fee' => 0,
            'minimum_balance' => 0,
            'is_active' => true,
        ]);

        $this->giroInstansi = Product::create([
            'product_code' => 'GIRO',
            'product_name' => 'Giro Instansi',
            'product_type' => 'Tabungan',
            'opening_fee' => 0,
            'minimum_balance' => 0,
            'is_active' => true,
        ]);

        $santriTibyan = Account::create([
            'account_number' => 'TBY001',
            'customer_id' => 101,
            'customer_name' => 'Ahmad Tibyan',
            'product_id' => $this->tibyan->id,
            'balance' => 200000,
            'status' => 'AKTIF',
            'open_date' => now()->toDateString(),
        ]);

        $santriKubar = Account::create([
            'account_number' => 'KBR001',
            'customer_id' => 102,
            'customer_name' => 'Budi Kubar',
            'product_id' => $this->kubar->id,
            'balance' => 500000,
            'status' => 'AKTIF',
            'open_date' => now()->toDateString(),
        ]);

        $merchantKoperasi = Account::create([
            'account_number' => 'INS-KOP-01',
            'customer_id' => 0,
            'customer_name' => 'Koperasi Pesantren',
            'product_id' => $this->giroInstansi->id,
            'balance' => 1000000,
            'status' => 'AKTIF',
            'open_date' => now()->toDateString(),
        ]);

        $this->coopBuy = TransactionType::firstOrCreate(
            ['code' => 'COOP-BUY'],
            [
                'name' => 'Belanja Koperasi',
                'category' => 'koperasi',
                'is_debit' => 1,
                'is_credit' => 0,
                'is_active' => 1,
            ]
        );

        $this->topupType = TransactionType::firstOrCreate(
            ['code' => 'TOPUP-SANTRI'],
            [
                'name' => 'Setoran Tunai Tabungan',
                'category' => 'topup',
                'is_debit' => 0,
                'is_credit' => 1,
                'is_active' => 1,
            ]
        );

        Transaction::create([
            'id' => (string) Str::uuid(),
            'transaction_type_id' => $this->coopBuy->id,
            'source_account' => $santriTibyan->account_number,
            'destination_account' => $merchantKoperasi->account_number,
            'reference_number' => 'KOP-20261225-TBY',
            'amount' => 15000,
            'description' => 'Belanja ATK Koperasi',
            'status' => 'success',
            'channel' => 'koperasi',
            'akad_type' => 'wadiah',
        ]);
        KoperasiTransaction::create([
            'account_number' => $santriTibyan->account_number,
            'reference_number' => 'KOP-20261225-TBY',
            'amount' => 15000,
            'balance_before' => 215000,
            'balance_after' => 200000,
            'outlet_name' => 'Koperasi Pusat',
            'item_description' => 'Belanja ATK Koperasi',
        ]);

        Transaction::create([
            'id' => (string) Str::uuid(),
            'transaction_type_id' => $this->coopBuy->id,
            'source_account' => $santriKubar->account_number,
            'destination_account' => $merchantKoperasi->account_number,
            'reference_number' => 'KOP-20261225-KBR',
            'amount' => 25000,
            'description' => 'Belanja Kitab Koperasi',
            'status' => 'success',
            'channel' => 'koperasi',
            'akad_type' => 'wadiah',
        ]);
        KoperasiTransaction::create([
            'account_number' => $santriKubar->account_number,
            'reference_number' => 'KOP-20261225-KBR',
            'amount' => 25000,
            'balance_before' => 525000,
            'balance_after' => 500000,
            'outlet_name' => 'Koperasi Pusat',
            'item_description' => 'Belanja Kitab Koperasi',
        ]);

        Transaction::create([
            'id' => (string) Str::uuid(),
            'transaction_type_id' => $this->topupType->id,
            'source_account' => null,
            'destination_account' => $santriTibyan->account_number,
            'reference_number' => 'TOPUP-20261225-TBY',
            'amount' => 100000,
            'description' => 'Setoran tunai wali santri',
            'status' => 'success',
            'channel' => 'teller',
            'akad_type' => 'wadiah',
        ]);

        Transaction::create([
            'id' => (string) Str::uuid(),
            'transaction_type_id' => null,
            'source_account' => $santriKubar->account_number,
            'destination_account' => null,
            'reference_number' => 'PAY-20261225-001',
            'amount' => 300000,
            'description' => 'Pembayaran SPP Bulanan [PAY-20261225-001]',
            'status' => 'success',
            'channel' => 'system',
            'akad_type' => 'wadiah',
        ]);
    }

    public function test_filter_koperasi_returns_breakdown_by_program(): void
    {
        $res = $this->actingAs($this->user, 'api')->getJson('/api/reports/transactions?payment_category=koperasi');

        $res->assertStatus(200)
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('summary.total_transactions', 2)
            ->assertJsonPath('summary.total_amount', 40000);

        $breakdown = collect($res->json('summary.breakdown_by_product'));
        $this->assertEquals(15000, $breakdown->firstWhere('product_name', 'Tibyan')['total_amount']);
        $this->assertEquals(25000, $breakdown->firstWhere('product_name', 'Kubar')['total_amount']);
    }

    public function test_filter_koperasi_by_tibyan_and_kubar_products(): void
    {
        $resTibyan = $this->actingAs($this->user, 'api')->getJson(
            "/api/reports/transactions?payment_category=koperasi&product_id={$this->tibyan->id}"
        );
        $resTibyan->assertStatus(200)
            ->assertJsonPath('summary.total_transactions', 1)
            ->assertJsonPath('summary.total_amount', 15000)
            ->assertJsonPath('data.data.0.product_name', 'Tibyan')
            ->assertJsonPath('data.data.0.outlet_name', 'Koperasi Pusat');

        $resKubar = $this->actingAs($this->user, 'api')->getJson(
            "/api/reports/transactions?payment_category=koperasi&product_id={$this->kubar->id}"
        );
        $resKubar->assertStatus(200)
            ->assertJsonPath('summary.total_transactions', 1)
            ->assertJsonPath('summary.total_amount', 25000)
            ->assertJsonPath('data.data.0.product_name', 'Kubar');
    }

    public function test_filter_pembayaran_paket_and_specific_transaction_type(): void
    {
        $resPaket = $this->actingAs($this->user, 'api')->getJson(
            '/api/reports/transactions?payment_category=pembayaran_paket'
        );
        $resPaket->assertStatus(200)
            ->assertJsonPath('summary.total_transactions', 1)
            ->assertJsonPath('summary.total_amount', 300000)
            ->assertJsonPath('data.data.0.reference_number', 'PAY-20261225-001')
            ->assertJsonPath('data.data.0.product_name', 'Kubar')
            ->assertJsonPath('data.data.0.payment_type_label', 'Pembayaran Paket');

        $resTopup = $this->actingAs($this->user, 'api')->getJson(
            "/api/reports/transactions?transaction_type_id={$this->topupType->id}&product_id={$this->tibyan->id}"
        );
        $resTopup->assertStatus(200)
            ->assertJsonPath('summary.total_transactions', 1)
            ->assertJsonPath('summary.total_amount', 100000)
            ->assertJsonPath('data.data.0.reference_number', 'TOPUP-20261225-TBY');
    }

    public function test_export_transaction_report_excel(): void
    {
        $res = $this->actingAs($this->user, 'api')->get(
            "/api/reports/transactions/export?payment_category=koperasi&product_id={$this->tibyan->id}"
        );

        $res->assertStatus(200);
        $this->assertStringContainsString(
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            (string) $res->headers->get('content-type')
        );
    }
}
