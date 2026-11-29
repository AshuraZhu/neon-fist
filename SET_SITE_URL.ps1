param(
  [Parameter(Mandatory=$true)]
  [string]$SiteUrl
)
# Set the public site URL in index.html so Open Graph / Twitter cards
# use absolute image URLs, and add og:url + canonical.
$u = $SiteUrl.Trim().TrimEnd('/')
if($u -notmatch '^https?://'){
  Write-Error "SiteUrl must start with http:// or https://"
  exit 1
}
$path = Join-Path $PSScriptRoot 'index.html'
$html = [IO.File]::ReadAllText($path, [Text.Encoding]::UTF8)

$html = $html -replace '(<meta property="og:image" content=")[^"]*(")', "`${1}$u/assets/og.jpg`${2}"
$html = $html -replace '(<meta name="twitter:image" content=")[^"]*(")', "`${1}$u/assets/og.jpg`${2}"
$html = $html -replace '(<meta property="og:url" content=")[^"]*(")', "`${1}$u/`${2}"
$html = $html -replace '(<link rel="canonical" href=")[^"]*(")', "`${1}$u/`${2}"

if($html -notmatch 'property="og:url"'){
  $html = $html -replace '</head>', "  <meta property=`"og:url`" content=`"$u/`">`r`n</head>"
}
if($html -notmatch 'rel="canonical"'){
  $html = $html -replace '</head>', "  <link rel=`"canonical`" href=`"$u/`">`r`n</head>"
}
[IO.File]::WriteAllText($path, $html, [Text.UTF8Encoding]::new($false))
Write-Host "Updated $path -> $u/"
