<?php

namespace App\Modules\Identity\Actions;

use Illuminate\Support\Facades\Password;
use Illuminate\Validation\ValidationException;

class SendPasswordResetLinkAction
{
    public function execute(array $data): string
    {
        $status = Password::sendResetLink($data);

        // Return the same response for both existing and unknown emails to prevent user enumeration.
        if ($status === Password::RESET_LINK_SENT || $status === Password::INVALID_USER) {
            return 'If an account exists with this email, a password reset link has been sent.';
        }

        throw ValidationException::withMessages([
            'email' => [__($status)],
        ]);
    }
}
