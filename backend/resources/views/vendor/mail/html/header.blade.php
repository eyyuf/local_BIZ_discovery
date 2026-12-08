@props(['url', 'message' => null])
@php
$logoPath = public_path('images/maed-logo.png');
@endphp
<tr>
<td class="header" style="padding: 25px 0 0 0; text-align: center;">
<table class="inner-header" align="center" width="570" cellpadding="0" cellspacing="0" role="presentation" style="margin: 0 auto; width: 570px; background-color: #0D0D0C; border-radius: 6px 6px 0 0;">
<tr>
<td align="center" style="padding: 18px 24px; text-align: center;">
<a href="{{ $url }}" style="display: inline-block; text-decoration: none;">
@if ($message instanceof \Illuminate\Mail\Message && file_exists($logoPath))
<img src="{{ $message->embed($logoPath) }}" alt="{{ config('app.name') }}" width="200" height="45" style="display: block; width: 200px; max-width: 100%; height: auto; margin: 0 auto; border: 0;">
@else
<span style="display: inline-block; color: #FFFFFF; font-size: 22px; font-weight: 800; letter-spacing: -0.02em; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
Ma<span style="color: #F59E0B;">&#9670;</span>ed <span style="color: #FBBF24; font-size: 14px; margin-left: 6px;">ማዕድ</span>
</span>
@endif
</a>
</td>
</tr>
</table>
</td>
</tr>
