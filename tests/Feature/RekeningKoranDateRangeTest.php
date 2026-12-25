<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\AccountMovement;
use App\Models\Product;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class RekeningKoranDateRangeTest extends TestCase
{
    use DatabaseMigrations;

    protected User $user;
    protected Account $account;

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

        $product = Product::create([
            'product_code' => 'TBY',
            'product_name' => 'Tibyan',
            'product_type' => 'Tabungan',
            'opening_fee' => 0,
            'minimum_balance' => 0,
            'is_active' => true,
        ]);

        $this->account = Account::create([
            'account_number' => '14470001',
            'customer_id' => 10,
            'customer_name' => 'Santri Mutasi',
            'product_id' => $product->id,
            'balance' => 250000,
            'status' => 'AKTIF',
            'open_date' => '2026-11-01',
        ]);

        $this->seedMovement('2026-11-10 09:00:00', 'credit', 200000, 0, 200000, 'Setoran Awal');
        $this->seedMovement('2026-12-05 10:30:00', 'debit', 50000, 200000, 150000, 'Belanja Koperasi');
        $this->seedMovement('2026-12-20 14:15:00', 'credit', 100000, 150000, 250000, 'Top-Up Orang Tua');
    }

    private function seedMovement(
        string $timestamp,
        string $type,
        float $amount,
        float $before,
        float $after,
        string $desc
    ): void {
        $txId = (string) Str::uuid();
        Transaction::create([
            'id' => $txId,
            'source_account' => $type === 'debit' ? $this->account->account_number : null,
            'destination_account' => $type === 'credit' ? $this->account->account_number : null,
            'reference_number' => 'REF-' . strtoupper(Str::random(6)),
            'amount' => $amount,
            'description' => $desc,
            'status' => 'success',
            'channel' => 'teller',
            'akad_type' => 'wadiah',
        ]);
        DB::table('transactions')->where('id', $txId)->update([
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);

        $movement = AccountMovement::create([
            'account_number' => $this->account->account_number,
            'transaction_id' => $txId,
            'type' => $type,
            'amount' => $amount,
            'balance_before' => $before,
            'balance_after' => $after,
            'description' => $desc,
        ]);
        DB::table('account_movements')->where('id', $movement->id)->update([
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);
    }

    public function test_account_transactions_endpoint_filters_by_date_range(): void
    {
        $res = $this->actingAs($this->user, 'api')->getJson(
            "/api/main/account/{$this->account->account_number}/transactions?start_date=2026-12-01&end_date=2026-12-15"
        );

        $res->assertStatus(200)
            ->assertJsonPath('data.total', 1)
            ->assertJsonPath('data.data.0.description', 'Belanja Koperasi');
    }

    public function test_rekening_koran_data_respects_date_range_and_opening_balance(): void
    {
        $res = $this->actingAs($this->user, 'api')->getJson(
            "/api/main/account/{$this->account->account_number}/rekening-koran?start_date=2026-12-01&end_date=2026-12-15&mode=detail"
        );

        $res->assertStatus(200)
            ->assertJsonPath('data.period_label', 'Periode: 01/12/2026 s/d 15/12/2026')
            ->assertJsonPath('data.total_count', 1)
            ->assertJsonPath('data.opening_balance', 200000)
            ->assertJsonPath('data.total_debit', 50000)
            ->assertJsonPath('data.total_credit', 0)
            ->assertJsonPath('data.closing_balance', 150000);
    }

    public function test_rekening_koran_data_swaps_reversed_dates_safely(): void
    {
        $res = $this->actingAs($this->user, 'api')->getJson(
            "/api/main/account/{$this->account->account_number}/rekening-koran?start_date=2026-12-15&end_date=2026-12-01&mode=detail"
        );

        $res->assertStatus(200)
            ->assertJsonPath('data.period_label', 'Periode: 01/12/2026 s/d 15/12/2026')
            ->assertJsonPath('data.total_count', 1);
    }
}
