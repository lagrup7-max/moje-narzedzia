# Uruchamia claude -p dla kazdej jednostki z listy, z ograniczona rownolegloscia. Idempotentny.
# Uzycie (z katalogu projektu, w karcie terminala):
#   powershell -File <skill>\scripts\uruchom.ps1 -Lista jednostki.txt -Polecenie polecenie.txt `
#       -Model sonnet -Effort medium -Rownolegle 8 -Gotowe "NOTATKI.md" -Wymagane "## Plan sesji" -Log logs\agenci [-Pelny]
# jednostki.txt: jedna sciezka katalogu na linie. polecenie.txt: tekst z {JEDNOSTKA}.
# Gotowe: plik w katalogu jednostki; jednostka pomijana, jesli istnieje i zawiera tekst -Wymagane (jesli podany).
param(
    [Parameter(Mandatory = $true)][string]$Lista,
    [Parameter(Mandatory = $true)][string]$Polecenie,
    [string]$Model = "sonnet",
    [string]$Effort = "medium",
    [int]$Rownolegle = 5,
    [Parameter(Mandatory = $true)][string]$Gotowe,
    [string]$Wymagane = "",
    [string]$Log = "logs\agenci",
    [string]$Narzedzia = "Read Write Edit Glob Grep Bash",
    # Domyslnie tryb lekki: --safe-mode (bez CLAUDE.md, skilli, wtyczek, hookow, MCP, stylu odpowiedzi)
    # + --tools (do kontekstu trafiaja tylko podane narzedzia). Narzut ~15 tys. zamiast ~100 tys. tokenow.
    # Polecenie musi wtedy zawierac wszystkie zasady (CLAUDE.md nie jest ladowany).
    # -Pelny: stary tryb (agent widzi CLAUDE.md, skille i MCP) - gdy naprawde ich potrzebuje.
    [switch]$Pelny,
    # Doradca: auto = haiku->sonnet, sonnet->opus, opus->brak; albo brak/haiku/sonnet/opus.
    [string]$Doradca = "auto"
)
$ErrorActionPreference = "Stop"
$narzCsv = (($Narzedzia -split '[\s,]+') | Where-Object { $_ }) -join ','
$trybFlagi = if ($Pelny) { "" } else { "--safe-mode --tools '$narzCsv' " }
if ($Doradca -eq "auto") { $Doradca = if ($Model -match "haiku") { "sonnet" } elseif ($Model -match "sonnet") { "opus" } else { "brak" } }
if ($Doradca -ne "brak") { $trybFlagi += "--advisor $Doradca " }
New-Item -ItemType Directory -Force -Path $Log | Out-Null
$szablon = Get-Content -Raw -Encoding UTF8 $Polecenie
$jednostki = Get-Content -Encoding UTF8 $Lista | Where-Object { $_.Trim() -ne "" }

function Test-Gotowe($dir) {
    $f = Join-Path $dir $Gotowe
    if (-not (Test-Path -LiteralPath $f)) { return $false }
    if ($Wymagane -eq "") { return $true }
    return [bool](Select-String -LiteralPath $f -SimpleMatch -Pattern $Wymagane -Quiet)
}

$krotkie = $jednostki | Where-Object { $_ -match '~\d' }
if ($krotkie) { Write-Warning "Sciezki w formacie 8.3 (np. SEBAST~1) blokuja zapis w claude -p. Uzyj pelnych sciezek: $($krotkie -join ', ')" }
$kolejka = New-Object System.Collections.Queue
foreach ($j in $jednostki) { if (Test-Gotowe $j) { Write-Host "pomijam (gotowe): $j" } else { $kolejka.Enqueue($j) } }
Write-Host ("Do zrobienia: {0} | model {1}/{2} | doradca {5} | rownolegle {3} | tryb {4}" -f $kolejka.Count, $Model, $Effort, $Rownolegle, $(if ($Pelny) { "pelny" } else { "lekki (safe-mode)" }), $Doradca)

$aktywne = @{}
$start = Get-Date
while ($kolejka.Count -gt 0 -or $aktywne.Count -gt 0) {
    while ($kolejka.Count -gt 0 -and $aktywne.Count -lt $Rownolegle) {
        $j = $kolejka.Dequeue()
        $nazwa = Split-Path $j -Leaf
        $prompt = $szablon.Replace("{JEDNOSTKA}", (Resolve-Path -LiteralPath $j).Path)
        $pf = Join-Path $Log "$nazwa.prompt.txt"
        Set-Content -LiteralPath $pf -Value $prompt -Encoding UTF8
        $out = Join-Path $Log "$nazwa.json"
        $err = Join-Path $Log "$nazwa.err.txt"
        $cmd = "Get-Content -Raw -Encoding UTF8 '$pf' | claude -p $trybFlagi--model $Model --effort $Effort --permission-mode acceptEdits --allowedTools '$narzCsv' --output-format json"
        $p = Start-Process powershell -ArgumentList "-NoProfile", "-Command", $cmd -RedirectStandardOutput $out -RedirectStandardError $err -WindowStyle Hidden -PassThru
        $aktywne[$p.Id] = @{ P = $p; J = $j; T = Get-Date }
        Write-Host ("{0:HH:mm:ss} START {1}" -f (Get-Date), $nazwa)
    }
    Start-Sleep -Seconds 5
    foreach ($id in @($aktywne.Keys)) {
        $a = $aktywne[$id]
        if ($a.P.HasExited) {
            $ok = Test-Gotowe $a.J
            $min = ((Get-Date) - $a.T).TotalMinutes
            Write-Host ("{0:HH:mm:ss} {1} {2} ({3:N1} min)" -f (Get-Date), ($(if ($ok) { "OK  " } else { "BLAD" })), (Split-Path $a.J -Leaf), $min)
            $aktywne.Remove($id)
        }
    }
}

# podsumowanie zuzycia z plikow JSON
$suma = 0; $koszt = 0.0; $wiersze = @()
foreach ($f in Get-ChildItem -Path $Log -Filter *.json) {
    try {
        $r = Get-Content -Raw -Encoding UTF8 $f.FullName | ConvertFrom-Json
        $u = $r.usage
        $t = [int64]$u.input_tokens + [int64]$u.output_tokens + [int64]$u.cache_read_input_tokens + [int64]$u.cache_creation_input_tokens
        $suma += $t; if ($r.total_cost_usd) { $koszt += [double]$r.total_cost_usd }
        $wiersze += [pscustomobject]@{ jednostka = $f.BaseName; tokeny = $t; tury = $r.num_turns; blad = $r.is_error }
    } catch { }
}
$wiersze | ConvertTo-Json | Set-Content -Encoding UTF8 (Join-Path $Log "podsumowanie.json")
Write-Host ("KONIEC: {0} jednostek w logu | tokeny razem {1:N0} | czas {2:N0} min" -f $wiersze.Count, $suma, ((Get-Date) - $start).TotalMinutes)
