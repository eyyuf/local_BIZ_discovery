<?php

namespace Tests\Feature;

use App\Modules\Identity\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class PasswordResetTest extends TestCase
{
    use RefreshDatabase;

    public function test_forgot_password_returns_neutral_success_without_user_enumeration(): void
    {
        Notification::fake();

        $user = User::factory()->create([
            'email' => 'reset+tag@example.com',
            'email_verified_at' => now(),
        ]);

        // 1. Existing user receives ResetPassword notification with encoded frontend URL
        $existingResponse = $this->postJson('/api/v1/auth/forgot-password', [
            'email' => 'reset+tag@example.com',
        ]);

        $existingResponse->assertStatus(200);
        Notification::assertSentTo($user, ResetPassword::class, function (ResetPassword $notification) use ($user) {
            $mail = $notification->toMail($user);
            return str_contains($mail->actionUrl, '/reset-password?token=')
                && str_contains($mail->actionUrl, 'email=' . urlencode('reset+tag@example.com'));
        });

        // 2. Unknown email returns the exact same 200 status and message
        $unknownResponse = $this->postJson('/api/v1/auth/forgot-password', [
            'email' => 'missing-user@example.com',
        ]);

        $unknownResponse->assertStatus(200);
        $this->assertSame(
            $existingResponse->json('message'),
            $unknownResponse->json('message')
        );
    }

    public function test_forgot_password_is_rate_limited(): void
    {
        Notification::fake();

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/forgot-password', [
                'email' => "ratelimit{$i}@example.com",
            ])->assertStatus(200);
        }

        $this->postJson('/api/v1/auth/forgot-password', [
            'email' => 'ratelimit5@example.com',
        ])->assertStatus(429);
    }

    public function test_reset_password_updates_password_clears_lock_and_revokes_tokens(): void
    {
        $user = User::factory()->create([
            'email' => 'locked-reset@example.com',
            'password' => Hash::make('OldPassword123!'),
            'locked_at' => now(),
            'email_verified_at' => now(),
        ]);

        $existingToken = $user->createToken('old-device')->plainTextToken;
        $this->assertDatabaseCount('personal_access_tokens', 1);

        $resetToken = Password::createToken($user);

        $response = $this->postJson('/api/v1/auth/reset-password', [
            'token' => $resetToken,
            'email' => 'locked-reset@example.com',
            'password' => 'NewPassword456!',
            'password_confirmation' => 'NewPassword456!',
        ]);

        $response->assertStatus(200);

        $freshUser = $user->fresh();
        $this->assertTrue(Hash::check('NewPassword456!', $freshUser->password));
        $this->assertNull($freshUser->locked_at);
        $this->assertDatabaseCount('personal_access_tokens', 0);

        // Old token cannot authenticate protected endpoints
        $this->withHeader('Authorization', 'Bearer ' . $existingToken)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(401);

        // Reusing the same reset token fails
        $this->postJson('/api/v1/auth/reset-password', [
            'token' => $resetToken,
            'email' => 'locked-reset@example.com',
            'password' => 'AnotherPass789!',
            'password_confirmation' => 'AnotherPass789!',
        ])->assertStatus(422);
    }
}
