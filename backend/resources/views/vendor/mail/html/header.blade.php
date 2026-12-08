@props(['url', 'message' => null])
@php
$logoPath = public_path('images/maed-logo.png');
@endphp
<tr>
<td class="header">
<a href="{{ $url }}" style="display: inline-block; text-decoration: none;">
@if ($message instanceof \Illuminate\Mail\Message && file_exists($logoPath))
<img src="{{ $message->embed($logoPath) }}" alt="{{ config('app.name') }}" width="200" style="display: block; width: 200px; max-width: 100%; height: auto; margin: 0 auto; border: 0;">
@else
<span style="display: inline-block; padding: 10px 20px; border-radius: 12px; background-color: #0D0D0C; border: 1px solid #F59E0B; color: #FFFFFF; font-size: 20px; font-weight: 800; letter-spacing: -0.02em;">
Ma<span style="color: #F59E0B;">&#9670;</span>ed <span style="color: #FBBF24; font-size: 14px; margin-left: 6px;">ማዕድ</span>
</span>
@endif
</a>
</td>
</tr>
