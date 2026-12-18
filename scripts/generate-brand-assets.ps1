# Reproducible vector-style branding. Uses Windows' built-in drawing library.
Add-Type -AssemblyName System.Drawing
$brandRoot = Split-Path -Parent $PSScriptRoot
$brandOutput = Join-Path $brandRoot 'assets/branding'
[System.IO.Directory]::CreateDirectory($brandOutput) | Out-Null

function Draw-RecipeMark($graphics, $monochrome, $part = 'all') {
    $brown = [System.Drawing.ColorTranslator]::FromHtml('#875244')
    $terra = [System.Drawing.ColorTranslator]::FromHtml('#C97A56')
    $sage = [System.Drawing.ColorTranslator]::FromHtml('#627C52')
    if ($monochrome) { $brown = $terra = $sage = [System.Drawing.Color]::White }
    $handles = [System.Drawing.Pen]::new($brown, 34)
    $rim = [System.Drawing.Pen]::new($brown, 38)
    $steam = [System.Drawing.Pen]::new($sage, 28)
    $fill = [System.Drawing.SolidBrush]::new($terra)
    foreach ($pen in @($handles, $rim, $steam)) {
        $pen.StartCap = $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
        $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    }
    $pot = [System.Drawing.Drawing2D.GraphicsPath]::new()
    try {
        $graphics.DrawBezier($handles, 336,527, 231,506, 237,627, 354,620)
        $graphics.DrawBezier($handles, 688,527, 793,506, 787,627, 670,620)
        $pot.AddLine(336,510,688,510)
        $pot.AddBezier(688,510,679,666,623,732,512,732)
        $pot.AddBezier(512,732,401,732,345,666,336,510)
        $pot.CloseFigure()
        $graphics.FillPath($fill, $pot)
        $graphics.DrawLine($rim,300,489,724,489)
        if ($part -ne 'body') {
            $graphics.DrawBezier($steam,421,405,379,361,465,341,424,292)
            $graphics.DrawBezier($steam,512,399,470,355,556,330,515,272)
            $graphics.DrawBezier($steam,603,405,561,361,647,341,606,292)
        }
    } finally {
        $pot.Dispose(); $handles.Dispose(); $rim.Dispose(); $steam.Dispose(); $fill.Dispose()
    }
}

function Save-BrandAsset($name, [int]$size, $background, $monochrome, $mark, $part = 'all') {
    # Draw at 2x then downsample for smooth edges, including small favicons.
    $canvas = [System.Drawing.Bitmap]::new($size * 2, $size * 2)
    $graphics = [System.Drawing.Graphics]::FromImage($canvas)
    $final = [System.Drawing.Bitmap]::new($size, $size)
    $finalGraphics = [System.Drawing.Graphics]::FromImage($final)
    try {
        $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $graphics.Clear($background)
        $graphics.ScaleTransform(($size * 2 / 1024), ($size * 2 / 1024))
        if ($mark) { Draw-RecipeMark $graphics $monochrome $part }
        $finalGraphics.Clear($background)
        $finalGraphics.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceOver
        $finalGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $finalGraphics.DrawImage($canvas, 0, 0, $size, $size)
        $final.Save((Join-Path $brandOutput $name), [System.Drawing.Imaging.ImageFormat]::Png)
    } finally {
        $graphics.Dispose(); $canvas.Dispose(); $finalGraphics.Dispose(); $final.Dispose()
    }
}
$cream = [System.Drawing.ColorTranslator]::FromHtml('#FFF4E8')
$clear = [System.Drawing.Color]::Transparent
Save-BrandAsset 'icon.png' 1024 $cream $false $true
Save-BrandAsset 'adaptive-foreground.png' 1024 $clear $false $true
Save-BrandAsset 'adaptive-monochrome.png' 1024 $clear $true $true
Save-BrandAsset 'adaptive-background.png' 1024 $cream $false $false
Save-BrandAsset 'splash.png' 512 $clear $false $true
Save-BrandAsset 'favicon.png' 64 $cream $false $true
Save-BrandAsset 'pot-body.png' 512 $clear $false $true 'body'
# A small transparent wisp is reused three times by the native animation.
$steamSprite = [System.Drawing.Bitmap]::new(200, 370)
$steamGraphics = [System.Drawing.Graphics]::FromImage($steamSprite)
$steamPen = [System.Drawing.Pen]::new([System.Drawing.ColorTranslator]::FromHtml('#627C52'), 28)
try {
    $steamGraphics.Clear($clear)
    $steamGraphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $steamGraphics.ScaleTransform(2, 2)
    $steamPen.StartCap = $steamPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $steamGraphics.DrawBezier($steamPen, 50,160, 8,116, 94,96, 53,47)
    $steamSprite.Save((Join-Path $brandOutput 'steam-wisp.png'), [System.Drawing.Imaging.ImageFormat]::Png)
} finally { $steamPen.Dispose(); $steamGraphics.Dispose(); $steamSprite.Dispose() }
Write-Output 'Generated Recipe Spot assets in assets/branding.'
