<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\ChartOfAccount;
use App\Models\PaymentPackage;
use App\Models\PaymentRecord;
use App\Models\PaymentRecordItem;
use App\Models\Product;
use App\Models\TransactionItem;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PaymentPackageUpdateTest extends TestCase
{
    use DatabaseMigrations;

    protected User $user;
    protected TransactionItem $trxSpp;
    protected TransactionItem $trxMakan;
    protected TransactionItem $trxAsrama;
    protected PaymentPackage $package;
    protected $itemSpp;
    protected $itemMakan;
    protected PaymentRecord $record;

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

        if (DB::getDriverName() === 'sqlite') {
            $this->assertEquals(1, DB::selectOne('PRAGMA foreign_keys')->foreign_keys);
        }

        $this->user = User::factory()->create();

        $product = Product::create([
            'product_code' => 'TAB-SAN',
            'product_name' => 'Tabungan Santri',
            'product_type' => 'Tabungan',
            'opening_fee' => 0,
            'minimum_balance' => 0,
            'is_active' => true,
        ]);

        $account = Account::create([
            'account_number' => '10001',
            'customer_id' => 1,
            'customer_name' => 'Santri Test',
            'product_id' => $product->id,
            'balance' => 500000,
            'status' => 'AKTIF',
            'open_date' => now()->toDateString(),
        ]);

        ChartOfAccount::create([
            'coa_code' => '4101',
            'account_name' => 'Pendapatan SPP',
            'account_type' => 'revenue',
            'level' => 1,
            'is_postable' => true,
            'is_active' => true,
        ]);

        $this->trxSpp = TransactionItem::create([
            'item_name' => 'SPP Bulanan',
            'default_amount' => 150000,
            'coa_code' => '4101',
            'entry_type' => 'credit',
            'value_mode' => 'fixed',
            'is_active' => true,
        ]);

        $this->trxMakan = TransactionItem::create([
            'item_name' => 'Uang Makan',
            'default_amount' => 300000,
            'coa_code' => '4101',
            'entry_type' => 'credit',
            'value_mode' => 'fixed',
            'is_active' => true,
        ]);

        $this->trxAsrama = TransactionItem::create([
            'item_name' => 'Uang Asrama',
            'default_amount' => 100000,
            'coa_code' => '4101',
            'entry_type' => 'credit',
            'value_mode' => 'fixed',
            'is_active' => true,
        ]);

        $this->package = PaymentPackage::create([
            'package_code' => 'PKT-TEST-7',
            'package_name' => 'Paket Reguler',
            'academic_year' => '2025/2026',
            'semester' => 'ganjil',
            'total_amount' => 450000,
            'saku_amount' => 0,
            'is_active' => true,
        ]);

        $this->itemSpp = $this->package->items()->create([
            'transaction_item_id' => $this->trxSpp->id,
            'item_name' => 'SPP Bulanan',
            'category' => 'pendidikan',
            'amount' => 150000,
            'is_saku' => false,
            'billing_frequency' => 'monthly',
        ]);

        $this->itemMakan = $this->package->items()->create([
            'transaction_item_id' => $this->trxMakan->id,
            'item_name' => 'Uang Makan',
            'category' => 'konsumsi',
            'amount' => 300000,
            'is_saku' => false,
            'billing_frequency' => 'monthly',
        ]);

        $this->record = PaymentRecord::create([
            'account_number' => $account->account_number,
            'package_id' => $this->package->id,
            'reference_number' => 'PAY-TEST-001',
            'total_amount' => 450000,
            'saku_allocated' => 0,
            'status' => 'paid',
            'paid_at' => now(),
            'processed_by' => $this->user->id,
        ]);

        PaymentRecordItem::create([
            'payment_record_id' => $this->record->id,
            'package_item_id' => $this->itemSpp->id,
            'transaction_item_id' => $this->trxSpp->id,
            'item_name' => 'SPP Bulanan',
            'category' => 'pendidikan',
            'amount' => 150000,
            'is_saku' => false,
        ]);

        PaymentRecordItem::create([
            'payment_record_id' => $this->record->id,
            'package_item_id' => $this->itemMakan->id,
            'transaction_item_id' => $this->trxMakan->id,
            'item_name' => 'Uang Makan',
            'category' => 'konsumsi',
            'amount' => 300000,
            'is_saku' => false,
        ]);
    }

    public function test_update_package_with_item_ids_preserves_ids_and_fk_references(): void
    {
        $response = $this->actingAs($this->user, 'api')->putJson(
            "/api/master/payment-package/{$this->package->id}",
            [
                'package_code' => 'PKT-TEST-7',
                'package_name' => 'Paket Reguler Revisi',
                'academic_year' => '2025/2026',
                'semester' => 'ganjil',
                'is_active' => true,
                'items' => [
                    [
                        'id' => $this->itemSpp->id,
                        'transaction_item_id' => $this->trxSpp->id,
                        'item_name' => 'SPP Bulanan',
                        'category' => 'pendidikan',
                        'amount' => 175000,
                        'is_saku' => false,
                        'billing_frequency' => 'monthly',
                    ],
                    [
                        'id' => $this->itemMakan->id,
                        'transaction_item_id' => $this->trxMakan->id,
                        'item_name' => 'Uang Makan',
                        'category' => 'konsumsi',
                        'amount' => 325000,
                        'is_saku' => false,
                        'billing_frequency' => 'monthly',
                    ],
                ],
            ]
        );

        $response->assertStatus(200)
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.package_name', 'Paket Reguler Revisi');

        $this->assertEquals(500000, (float) $this->package->fresh()->total_amount);
        $this->assertDatabaseHas('payment_package_items', ['id' => $this->itemSpp->id, 'amount' => 175000]);
        $this->assertDatabaseHas('payment_package_items', ['id' => $this->itemMakan->id, 'amount' => 325000]);
        $this->assertDatabaseHas('payment_record_items', [
            'payment_record_id' => $this->record->id,
            'package_item_id' => $this->itemSpp->id,
            'amount' => 150000,
        ]);
    }

    public function test_update_package_without_item_ids_matches_existing_items_in_place(): void
    {
        $response = $this->actingAs($this->user, 'api')->putJson(
            "/api/master/payment-package/{$this->package->id}",
            [
                'package_code' => 'PKT-TEST-7',
                'package_name' => 'Paket Tanpa ID Item',
                'semester' => 'ganjil',
                'is_active' => true,
                'items' => [
                    [
                        'transaction_item_id' => $this->trxSpp->id,
                        'item_name' => 'SPP Bulanan',
                        'category' => 'pendidikan',
                        'amount' => 200000,
                        'is_saku' => false,
                        'billing_frequency' => 'monthly',
                    ],
                    [
                        'transaction_item_id' => $this->trxMakan->id,
                        'item_name' => 'Uang Makan',
                        'category' => 'konsumsi',
                        'amount' => 300000,
                        'is_saku' => false,
                        'billing_frequency' => 'monthly',
                    ],
                ],
            ]
        );

        $response->assertStatus(200);
        $this->assertEquals(500000, (float) $this->package->fresh()->total_amount);
        $this->assertDatabaseHas('payment_package_items', ['id' => $this->itemSpp->id, 'amount' => 200000]);
        $this->assertDatabaseHas('payment_package_items', ['id' => $this->itemMakan->id, 'amount' => 300000]);
    }

    public function test_update_package_removing_used_item_nullifies_record_item_fk_and_keeps_snapshot(): void
    {
        $response = $this->actingAs($this->user, 'api')->putJson(
            "/api/master/payment-package/{$this->package->id}",
            [
                'package_code' => 'PKT-TEST-7',
                'package_name' => 'Paket Ganti Komponen',
                'semester' => 'ganjil',
                'is_active' => true,
                'items' => [
                    [
                        'id' => $this->itemSpp->id,
                        'transaction_item_id' => $this->trxSpp->id,
                        'item_name' => 'SPP Bulanan',
                        'category' => 'pendidikan',
                        'amount' => 150000,
                        'is_saku' => false,
                        'billing_frequency' => 'monthly',
                    ],
                    [
                        'transaction_item_id' => $this->trxAsrama->id,
                        'item_name' => 'Uang Asrama',
                        'category' => 'asrama',
                        'amount' => 100000,
                        'is_saku' => false,
                        'billing_frequency' => 'monthly',
                    ],
                ],
            ]
        );

        $response->assertStatus(200);
        $this->assertEquals(250000, (float) $this->package->fresh()->total_amount);
        $this->assertDatabaseMissing('payment_package_items', ['id' => $this->itemMakan->id]);
        $this->assertDatabaseHas('payment_record_items', [
            'payment_record_id' => $this->record->id,
            'package_item_id' => null,
            'item_name' => 'Uang Makan',
            'amount' => 300000,
        ]);
    }
}
