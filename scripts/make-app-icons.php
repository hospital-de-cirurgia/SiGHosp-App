<?php

declare(strict_types=1);

$root = dirname(__DIR__);
$srcPath = $root.'/assets/sighosp-logo.png';
$src = @imagecreatefrompng($srcPath);
if ($src === false) {
    fwrite(STDERR, "Não foi possível ler {$srcPath}\n");
    exit(1);
}

$srcW = imagesx($src);
$srcH = imagesy($src);
echo "Fonte: {$srcW}x{$srcH}\n";

/** @param array{0:int,1:int,2:int}|null $bgRgb */
function fitSquare(GdImage $src, int $size, ?array $bgRgb = null, float $scale = 1.0): GdImage
{
    $dst = imagecreatetruecolor($size, $size);
    imagealphablending($dst, false);
    imagesavealpha($dst, true);

    if ($bgRgb === null) {
        $transparent = imagecolorallocatealpha($dst, 0, 0, 0, 127);
        imagefilledrectangle($dst, 0, 0, $size, $size, $transparent);
        imagealphablending($dst, true);
    } else {
        $bg = imagecolorallocate($dst, $bgRgb[0], $bgRgb[1], $bgRgb[2]);
        imagefilledrectangle($dst, 0, 0, $size, $size, $bg);
        imagealphablending($dst, true);
    }

    $srcW = imagesx($src);
    $srcH = imagesy($src);
    $target = (int) round($size * $scale);
    $ratio = min($target / $srcW, $target / $srcH);
    $w = max(1, (int) round($srcW * $ratio));
    $h = max(1, (int) round($srcH * $ratio));
    $x = (int) floor(($size - $w) / 2);
    $y = (int) floor(($size - $h) / 2);
    imagecopyresampled($dst, $src, $x, $y, 0, 0, $w, $h, $srcW, $srcH);

    return $dst;
}

function solidSquare(int $size, array $bgRgb): GdImage
{
    $dst = imagecreatetruecolor($size, $size);
    $bg = imagecolorallocate($dst, $bgRgb[0], $bgRgb[1], $bgRgb[2]);
    imagefilledrectangle($dst, 0, 0, $size, $size, $bg);

    return $dst;
}

function savePng(GdImage $img, string $path): void
{
    imagepng($img, $path, 6);
    imagedestroy($img);
    echo "Gerado: {$path}\n";
}

$brand = [37, 51, 93]; // #25335D

// Ícone principal (iOS / Expo): logo sobre o navy da marca.
savePng(fitSquare($src, 1024, $brand, 0.86), $root.'/assets/icon.png');

// Adaptive Android: foreground transparente (safe zone) + fundo sólido.
savePng(fitSquare($src, 1024, null, 0.66), $root.'/assets/android-icon-foreground.png');
savePng(solidSquare(1024, $brand), $root.'/assets/android-icon-background.png');

// Monochrome a partir do foreground redimensionado.
$fitted = fitSquare($src, 256, null, 0.66);
$mono = imagecreatetruecolor(1024, 1024);
imagealphablending($mono, false);
imagesavealpha($mono, true);
$clear = imagecolorallocatealpha($mono, 0, 0, 0, 127);
imagefilledrectangle($mono, 0, 0, 1024, 1024, $clear);

$tmp = imagecreatetruecolor(1024, 1024);
imagealphablending($tmp, false);
imagesavealpha($tmp, true);
imagefilledrectangle($tmp, 0, 0, 1024, 1024, $clear);
imagealphablending($tmp, true);
imagecopyresampled($tmp, $fitted, 0, 0, 0, 0, 1024, 1024, 256, 256);
imagedestroy($fitted);

imagealphablending($mono, true);
for ($y = 0; $y < 1024; $y += 2) {
    for ($x = 0; $x < 1024; $x += 2) {
        $rgba = imagecolorat($tmp, $x, $y);
        $a = ($rgba & 0x7F000000) >> 24;
        if ($a > 110) {
            continue;
        }
        $r = ($rgba >> 16) & 0xFF;
        $g = ($rgba >> 8) & 0xFF;
        $b = $rgba & 0xFF;
        $luma = (int) round(0.2126 * $r + 0.7152 * $g + 0.0722 * $b);
        if ($luma < 210) {
            $ink = imagecolorallocatealpha($mono, 0, 0, 0, 0);
            imagesetpixel($mono, $x, $y, $ink);
            if ($x + 1 < 1024) {
                imagesetpixel($mono, $x + 1, $y, $ink);
            }
            if ($y + 1 < 1024) {
                imagesetpixel($mono, $x, $y + 1, $ink);
            }
            if ($x + 1 < 1024 && $y + 1 < 1024) {
                imagesetpixel($mono, $x + 1, $y + 1, $ink);
            }
        }
    }
}
imagedestroy($tmp);
savePng($mono, $root.'/assets/android-icon-monochrome.png');

savePng(fitSquare($src, 48, $brand, 0.86), $root.'/assets/favicon.png');
savePng(fitSquare($src, 512, null, 0.92), $root.'/assets/splash-icon.png');

imagedestroy($src);
echo "Ícones atualizados.\n";
