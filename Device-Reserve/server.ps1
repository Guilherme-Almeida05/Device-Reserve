# Servidor HTTP local com persistência JSON e sincronização multi-unidades (/api/sync)

param(
  [int]$Port = 8081
)

$RootDir = $PSScriptRoot
$DbFile = Join-Path $RootDir "db-state.json"

$Listener = New-Object System.Net.HttpListener
$Prefix = "http://localhost:$Port/"
$Listener.Prefixes.Add($Prefix)
$Listener.Start()

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " DEVICE-RESERVE Multi-Tenant Server rodando em: $Prefix" -ForegroundColor Green
Write-Host " Persistência em disco: $DbFile" -ForegroundColor Gray
Write-Host "==========================================================" -ForegroundColor Cyan

$ServerState = @{
  tenants       = @{}
  inventory     = $null
  requests      = @()
  deletedIds    = @()
  lastClearedAt = 0
  logs          = @()
  settings      = @{}
  timestamp     = 0
}

if (Test-Path $DbFile) {
  try {
    $SavedRaw = [System.IO.File]::ReadAllText($DbFile, [System.Text.Encoding]::UTF8)
    $Parsed = $SavedRaw | ConvertFrom-Json
    if ($Parsed.inventory) { $ServerState.inventory = $Parsed.inventory }
    if ($Parsed.requests) { $ServerState.requests = @($Parsed.requests) }
    if ($Parsed.deletedIds) { $ServerState.deletedIds = @($Parsed.deletedIds) }
    if ($Parsed.lastClearedAt) { $ServerState.lastClearedAt = [long]$Parsed.lastClearedAt }
    if ($Parsed.logs) { $ServerState.logs = @($Parsed.logs) }
    if ($Parsed.settings) { $ServerState.settings = $Parsed.settings }
    if ($Parsed.tenants) { $ServerState.tenants = $Parsed.tenants }
    if ($Parsed.timestamp) { $ServerState.timestamp = [long]$Parsed.timestamp }
  } catch {}
}

$MimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".svg"  = "image/svg+xml"
  ".png"  = "image/png"
  ".jpg"  = "image/jpeg"
  ".ico"  = "image/x-icon"
}

try {
  while ($Listener.IsListening) {
    $Context = $Listener.GetContext()
    $Request = $Context.Request
    $Response = $Context.Response

    $Response.Headers.Add("Access-Control-Allow-Origin", "*")
    $Response.Headers.Add("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")
    $Response.Headers.Add("Access-Control-Allow-Headers", "Content-Type, Accept, Cache-Control")
    $Response.Headers.Add("Cache-Control", "no-cache, no-store, must-revalidate")

    $UrlPath = $Request.Url.LocalPath

    if ($Request.HttpMethod -eq "OPTIONS") {
      $Response.StatusCode = 200
      $Response.Close()
      continue
    }

    if ($UrlPath -eq "/api/sync") {
      if ($Request.HttpMethod -eq "POST" -or $Request.HttpMethod -eq "PUT") {
        $Reader = New-Object System.IO.StreamReader($Request.InputStream, [System.Text.Encoding]::UTF8)
        $BodyStr = $Reader.ReadToEnd()
        $Reader.Close()
        if ($BodyStr) {
          try {
            $Incoming = $BodyStr | ConvertFrom-Json
            if ($Incoming.tenants) {
              $ServerState.tenants = $Incoming.tenants
            }
            if ($Incoming.inventory) {
              $ServerState.inventory = $Incoming.inventory
            }

            $Action = if ($Incoming.action) { $Incoming.action } else { "SYNC" }
            $NowMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()

            if ($Action -eq "CLEAR_ALL") {
              $ServerState.requests = @()
              $ServerState.deletedIds = @()
              $ServerState.lastClearedAt = $NowMs
            } elseif ($Action -eq "RESET_DEMO") {
              $ServerState.requests = if ($Incoming.requests) { @($Incoming.requests) } else { @() }
              $ServerState.deletedIds = @()
              $ServerState.lastClearedAt = $NowMs
            } elseif ($Action -eq "DELETE_ONE" -and $Incoming.deletedId) {
              $DelId = [string]$Incoming.deletedId
              if ($ServerState.deletedIds -notcontains $DelId) {
                $ServerState.deletedIds += $DelId
              }
              $ServerState.requests = @($ServerState.requests | Where-Object { $_.id -ne $DelId })
            } elseif ($null -ne $Incoming.requests) {
              $Map = @{}
              foreach ($r in $ServerState.requests) {
                if ($r -and $r.id -and ($ServerState.deletedIds -notcontains $r.id)) {
                  $Map[$r.id] = $r
                }
              }
              foreach ($r in $Incoming.requests) {
                if ($r -and $r.id -and ($ServerState.deletedIds -notcontains $r.id)) {
                  if (-not $Map.ContainsKey($r.id)) {
                    $Map[$r.id] = $r
                  } else {
                    $Existing = $Map[$r.id]
                    $tInStr = if ($r.updatedAt) { [string]$r.updatedAt } elseif ($r.createdAt) { [string]$r.createdAt } else { "" }
                    $tExStr = if ($Existing.updatedAt) { [string]$Existing.updatedAt } elseif ($Existing.createdAt) { [string]$Existing.createdAt } else { "" }
                    if ($tInStr -ge $tExStr) {
                      $Map[$r.id] = $r
                    }
                  }
                }
              }
              $ServerState.requests = @($Map.Values | Sort-Object -Property createdAt -Descending)
            }

            if ($Incoming.logs) {
              $LogMap = @{}
              foreach ($l in $ServerState.logs) { if ($l -and $l.id) { $LogMap[$l.id] = $l } }
              foreach ($l in $Incoming.logs) { if ($l -and $l.id) { $LogMap[$l.id] = $l } }
              $ServerState.logs = @($LogMap.Values | Select-Object -First 200)
            }

            if ($Incoming.settings) {
              $ServerState.settings = $Incoming.settings
            }

            $ServerState.timestamp = $NowMs
            $StateJsonToSave = $ServerState | ConvertTo-Json -Depth 12 -Compress
            [System.IO.File]::WriteAllText($DbFile, $StateJsonToSave, [System.Text.Encoding]::UTF8)
          } catch {}
        }
      }

      $OutEnvelope = @{
        success = $true
        data    = $ServerState
      } | ConvertTo-Json -Depth 12 -Compress

      $Buffer = [System.Text.Encoding]::UTF8.GetBytes($OutEnvelope)
      $Response.ContentType = "application/json; charset=utf-8"
      $Response.ContentLength64 = $Buffer.Length
      $Response.StatusCode = 200
      $Response.OutputStream.Write($Buffer, 0, $Buffer.Length)
      $Response.Close()
      continue
    }

    if ($UrlPath -eq "/" -or $UrlPath -eq "") {
      $UrlPath = "/index.html"
    }

    $SafeRelPath = $UrlPath.TrimStart('/').Replace('/', '\')
    $FilePath = Join-Path $RootDir $SafeRelPath

    if (Test-Path $FilePath -PathType Leaf) {
      $Ext = [System.IO.Path]::GetExtension($FilePath).ToLower()
      $ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "application/octet-stream" }
      $Bytes = [System.IO.File]::ReadAllBytes($FilePath)
      $Response.ContentType = $ContentType
      $Response.ContentLength64 = $Bytes.Length
      $Response.StatusCode = 200
      $Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
    } else {
      $NotFoundBytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found: $UrlPath")
      $Response.StatusCode = 404
      $Response.OutputStream.Write($NotFoundBytes, 0, $NotFoundBytes.Length)
    }

    $Response.Close()
  }
} finally {
  $Listener.Stop()
}
