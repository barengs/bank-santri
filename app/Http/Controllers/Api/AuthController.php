<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\User;
use App\Support\AuditContext;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Tymon\JWTAuth\Exceptions\JWTException;
use Tymon\JWTAuth\Facades\JWTAuth;

class AuthController extends Controller
{
    public function __construct()
    {
        $this->middleware('auth:api', ['except' => ['login', 'refresh']]);
    }

    public function login(Request $request)
    {
        $loginInput = $request->input('email') ?? $request->input('username');
        $password = $request->input('password') ?? $request->input('pin');

        if (empty($loginInput) || empty($password)) {
            $this->logAuthActivity(
                'login_failed',
                'Login gagal: email/username atau password/PIN kosong',
                422,
                null,
                ['login_input' => $loginInput ?: null, 'reason' => 'missing_credentials']
            );
            return response()->json([
                'status'  => 'error',
                'message' => 'Email/Username dan Password/PIN wajib diisi.',
            ], 422);
        }

        // Cari user berdasarkan email atau name
        $user = \App\Models\User::where('email', $loginInput)
            ->orWhere('name', $loginInput)
            ->first();

        if (!$user || !\Illuminate\Support\Facades\Hash::check($password, $user->password)) {
            $this->logAuthActivity(
                'login_failed',
                "Login gagal untuk akun {$loginInput}",
                401,
                $user,
                ['login_input' => $loginInput, 'reason' => 'invalid_credentials']
            );
            return response()->json([
                'status'  => 'error',
                'message' => 'Email/ID Petugas atau Password/PIN salah.',
            ], 401);
        }

        try {
            if (!$token = JWTAuth::fromUser($user)) {
                $this->logAuthActivity(
                    'login_failed',
                    "Login gagal: token tidak dapat dibuat untuk {$user->email}",
                    401,
                    $user,
                    ['login_input' => $loginInput, 'reason' => 'token_creation_failed']
                );
                return response()->json([
                    'status'  => 'error',
                    'message' => 'Gagal membuat token otentikasi.',
                ], 401);
            }
        } catch (JWTException $e) {
            $this->logAuthActivity(
                'login_failed',
                "Login error: {$e->getMessage()}",
                500,
                $user,
                ['login_input' => $loginInput, 'reason' => 'jwt_exception']
            );
            return response()->json([
                'status'  => 'error',
                'message' => 'Gagal membuat token: ' . $e->getMessage(),
            ], 500);
        }

        $role = $user->getRoleNames()->first() ?? $user->role ?? 'kasir_koperasi';
        $this->logAuthActivity(
            'login',
            "User {$user->name} berhasil login",
            200,
            $user,
            ['login_input' => $loginInput, 'role' => $role]
        );

        // JWTAuth::fromUser() tidak menyetel user pada guard auth:api,
        // dan request login tidak membawa header Bearer, sehingga
        // auth('api')->user() akan null. Kita kirimkan user secara eksplisit.
        return $this->respondWithToken($token, $user);
    }

    public function me()
    {
        return response()->json([
            'status' => 'success',
            'data'   => auth('api')->user(),
        ]);
    }

    public function logout()
    {
        $user = auth('api')->user();
        auth('api')->logout();

        $this->logAuthActivity(
            'logout',
            $user ? "User {$user->name} berhasil logout" : 'User berhasil logout',
            200,
            $user
        );

        return response()->json(['message' => 'Berhasil logout.']);
    }

    public function refresh()
    {
        try {
            $token = JWTAuth::refresh(JWTAuth::getToken());
            $user = JWTAuth::setToken($token)->toUser();

            $this->logAuthActivity(
                'token_refresh',
                $user ? "Token diperbarui untuk {$user->name}" : 'Token diperbarui',
                200,
                $user
            );

            return $this->respondWithToken($token, $user);
        } catch (JWTException $e) {
            $this->logAuthActivity(
                'token_refresh_failed',
                'Gagal memperbarui token otentikasi',
                401,
                null,
                ['reason' => 'jwt_refresh_failed']
            );
            return response()->json([
                'status'  => 'error',
                'message' => 'Token tidak dapat diperbarui. Silakan login ulang.',
            ], 401);
        }
    }

    protected function logAuthActivity(
        string $event,
        string $description,
        int $statusCode,
        ?User $user = null,
        array $properties = []
    ): void {
        try {
            $status = $statusCode >= 500 ? 'error' : ($statusCode >= 400 ? 'failed' : 'success');
            $logger = activity('auth')->event($event);

            if ($user) {
                $logger->causedBy($user)->performedOn($user);
            }

            $logger->withProperties($properties)
                ->tap(function (ActivityLog $activity) use ($statusCode, $status) {
                    $activity->http_method = 'POST';
                    $activity->status_code = $statusCode;
                    $activity->status      = $status;
                })
                ->log($description);

            AuditContext::markAuthLogged();
        } catch (\Throwable $e) {
            // Jangan gagalkan flow autentikasi akibat kegagalan logging
        }
    }

    protected function respondWithToken($token, ?\App\Models\User $user = null)
    {
        $user = $user ?? auth('api')->user();
        if ($user) {
            $user->loadMissing('roles.product');
        }
        $roles = $user ? $user->getRoleNames()->toArray() : [];
        $activeRole = !empty($roles) ? $roles[0] : ($user?->role ?? 'kasir_koperasi');
        $activeRoleModel = $user?->roles->first();
        $productId = $user && method_exists($user, 'getActiveProductId') ? $user->getActiveProductId() : null;

        $userData = $user ? array_merge($user->toArray(), [
            'role'       => $activeRole,
            'roles'      => $roles,
            'product_id' => $productId,
            'product'    => $activeRoleModel?->product ? [
                'id'           => $activeRoleModel->product->id,
                'product_name' => $activeRoleModel->product->product_name,
                'product_code' => $activeRoleModel->product->product_code,
            ] : null,
        ]) : null;

        return response()->json([
            'status'       => 'success',
            'access_token' => $token,
            'token_type'   => 'bearer',
            'expires_in'   => config('jwt.ttl') * 60,
            'user'         => $userData,
        ]);
    }
}
