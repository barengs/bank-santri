<!DOCTYPE html>
<html>
<head>
    <title>Handing over session... - Baitul Maal Santri</title>
    <link rel="icon" type="image/png" href="/favicon.png">
</head>
<body style="background: #f8fafc; color: #0f172a; font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0;">
    <div style="text-align: center;">
        <img src="/images/logo-bms.png" alt="Baitul Maal Santri" style="width: 64px; height: 64px; object-fit: contain; margin: 0 auto 16px; display: block;" />
        <div style="margin-bottom: 20px;">Memasuki Baitul Maal Santri...</div>
        <div style="width: 40px; height: 40px; border: 4px solid #e2e8f0; border-top-color: #085E24; border-radius: 50%; animation: spin 1s linear infinite; margin: auto;"></div>
    </div>

    <script>
        const token = "{{ $token }}";
        if (token) {
            localStorage.setItem('token', token);
            // Optional: Store user info if helpful for initial UX
            @if(isset($user))
                localStorage.setItem('user', JSON.stringify({
                    id: "{{ $user->id }}",
                    name: "{{ $user->name }}",
                    email: "{{ $user->email }}",
                    role: "{{ $user->role }}"
                }));
            @endif
        }
        
        // Final Handover to the React Dashboard
        window.location.href = '/';
    </script>

    <style>
        @keyframes spin { to { transform: rotate(360deg); } }
    </style>
</body>
</html>
