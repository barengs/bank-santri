<?php

use App\Models\Menu;
use App\Models\Role;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        $masterMenu = Menu::where('name', 'Master Data')->whereNull('parent_id')->first();
        if (!$masterMenu) {
            return;
        }

        $maxOrder = Menu::where('parent_id', $masterMenu->id)->max('sort_order') ?? 6;

        $printerMenu = Menu::updateOrCreate(
            ['path' => '/master/printer'],
            [
                'name'       => 'Pengaturan Printer',
                'icon'       => 'Printer',
                'parent_id'  => $masterMenu->id,
                'sort_order' => $maxOrder + 1,
            ]
        );

        $roleIds = Role::whereIn('name', ['admin', 'adminbank', 'teller'])->pluck('id');
        if ($roleIds->isNotEmpty()) {
            $printerMenu->roles()->syncWithoutDetaching($roleIds);
        }
    }

    public function down(): void
    {
        Menu::where('path', '/master/printer')->delete();
    }
};
