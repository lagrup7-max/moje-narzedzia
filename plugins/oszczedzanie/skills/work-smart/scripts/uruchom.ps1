# Uruchamia claude -p dla kazdej jednostki z listy, z ograniczona rownolegloscia. Idempotentny.
# Uzycie (z katalogu projektu, w karcie terminala):
#   powershell -File <skill>\scripts\uruchom.ps1 -Lista jednostki.txt -Polecenie polecenie.txt `
#       -Model sonnet -Effort medium -Rownolegle 8 -Gotowe "NOTATKI.md" -Wymagane "## Plan sesji" -Log logs\agenci [-Pelny] `
#       [-Sprawdz "python -I sprawdz.py {JEDNOSTKA}"] [-Budzet 2000000]
# jednostki.txt: jedna sciezka katalogu na linie. polecenie.txt: tekst z {JEDNOSTKA}.
# Gotowe: plik w katalogu jednostki; jednostka gotowa, gdy istnieje, zawiera -Wymagane (jesli podany)
#   i polecenie -Sprawdz (jesli podane) konczy sie kodem 0.
# Jednostka jest OK tylko, gdy: claude -p zakonczyl sie bez bledu (is_error false w JSON), wynik jest gotowy
#   i nie zmienila ustawien kontroli (-Chronione) w swoim katalogu. Wzor kontroli: ECC (affaan-m/ecc, MIT).
# Wznowienie: znacznik <Log>\<jednostka>.sprawdzone trzyma skrot SHA256 sprawdzonego wyniku; jednostka jest
#   pomijana bez ponownej kontroli tylko, gdy wynik sie od tego czasu nie zmienil. Inaczej kontrola od nowa.
# Budzet: limit tokenow tego uruchomienia (0 = bez limitu). Nowa jednostka startuje tylko, gdy zuzyte tokeny
#   + srednia na jednostke x liczba trwajacych < Budzet. Pierwsza tura (-Rownolegle jednostek) startuje zawsze.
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
    [string]$Doradca = "auto",
    # Polecenie kontroli wyniku (kod 0 = dobry); {JEDNOSTKA} = sciezka katalogu jednostki.
    [string]$Sprawdz = "",
    # Limit tokenow tego uruchomienia; 0 = bez limitu.
    [int64]$Budzet = 0,
    # Ustawienia kontroli, ktorych jednostka nie moze zmienic (nazwy plikow, * dozwolona; "" = bez kontroli).
    # W trybie lekkim hooki (np. straznik jakosci) nie dzialaja, wiec pilnuje tego skrypt.
    [string]$Chronione = ".eslintrc* eslint.config.* .prettierrc* prettier.config.* biome.json* .stylelintrc* stylelint.config.* .markdownlint* ruff.toml .ruff.toml pytest.ini .coveragerc mypy.ini tsconfig*.json jest.config.* vitest.config.* playwright.config.* .pre-commit-config.yaml .shellcheckrc"
)
$ErrorActionPreference = "Stop"
$narzCsv = (($Narzedzia -split '[\s,]+') | Where-Object { $_ }) -join ','
$trybFlagi = if ($Pelny) { "" } else { "--safe-mode --tools '$narzCsv' " }
if ($Doradca -eq "auto") { $Doradca = if ($Model -match "haiku") { "sonnet" } elseif ($Model -match "sonnet") { "opus" } else { "brak" } }
if ($Doradca -ne "brak") { $trybFlagi += "--advisor $Doradca " }
New-Item -ItemType Directory -Force -Path $Log | Out-Null
$szablon = Get-Content -Raw -Encoding UTF8 $Polecenie
$jednostki = Get-Content -Encoding UTF8 $Lista | Where-Object { $_.Trim() -ne "" }
$wzoryChronione = ($Chronione -split '\s+') | Where-Object { $_ }

function Test-Gotowe($dir) {
    $f = Join-Path $dir $Gotowe
    if (-not (Test-Path -LiteralPath $f)) { return $false }
    if ($Wymagane -ne "" -and -not (Select-String -LiteralPath $f -SimpleMatch -Pattern $Wymagane -Quiet)) { return $false }
    if ($Sprawdz -ne "") {
        $cmd = $Sprawdz.Replace("{JEDNOSTKA}", (Resolve-Path -LiteralPath $dir).Path)
        & powershell -NoProfile -Command $cmd *> $null
        if ($LASTEXITCODE -ne 0) { return $false }
    }
    return $true
}

function Get-Skrot($dir) {
    $f = Join-Path $dir $Gotowe
    if (-not (Test-Path -LiteralPath $f)) { return "" }
    return (Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash
}

function Get-Znacznik($nazwa) { Join-Path $Log "$nazwa.sprawdzone" }
# Znacznik nieudanego przebiegu: taka jednostka wraca do kolejki, nawet gdy jej plik wyglada na gotowy.
function Get-ZnacznikBledu($nazwa) { Join-Path $Log "$nazwa.blad" }

# Skroty plikow ustawien kontroli w katalogu jednostki (bez node_modules i .git).
function Get-Chronione($dir) {
    $wynik = @{}
    if ($wzoryChronione.Count -eq 0) { return $wynik }
    $pliki = Get-ChildItem -LiteralPath $dir -Recurse -File -Force -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -notmatch '[\\/](node_modules|\.git)[\\/]' }
    foreach ($p in $pliki) {
        foreach ($w in $wzoryChronione) {
            if ($p.Name -like $w) { $wynik[$p.FullName] = (Get-FileHash -LiteralPath $p.FullName -Algorithm SHA256).Hash; break }
        }
    }
    $wf = Join-Path $dir ".github\workflows"
    if (Test-Path -LiteralPath $wf) {
        foreach ($p in Get-ChildItem -LiteralPath $wf -File -Force) { $wynik[$p.FullName] = (Get-FileHash -LiteralPath $p.FullName -Algorithm SHA256).Hash }
    }
    return $wynik
}

# Zmienione albo usuniete pliki ustawien (nowe sa dozwolone).
function Get-ZmianyChronionych($przed, $dir) {
    $po = Get-Chronione $dir
    $zmiany = @()
    foreach ($k in $przed.Keys) { if (-not $po.ContainsKey($k) -or $po[$k] -ne $przed[$k]) { $zmiany += (Split-Path $k -Leaf) } }
    return $zmiany
}

# Wynik claude -p z pliku JSON: tokeny, blad, tury, koszt; $null = brak albo nieczytelny.
function Get-Wynik($out) {
    if (-not (Test-Path -LiteralPath $out)) { return $null }
    try {
        $r = Get-Content -Raw -Encoding UTF8 $out | ConvertFrom-Json
        $u = $r.usage
        $t = [int64]$u.input_tokens + [int64]$u.output_tokens + [int64]$u.cache_read_input_tokens + [int64]$u.cache_creation_input_tokens
        return [pscustomobject]@{ tokeny = $t; blad = [bool]$r.is_error; tury = $r.num_turns; koszt = [double]$r.total_cost_usd }
    } catch { return $null }
}

$krotkie = $jednostki | Where-Object { $_ -match '~\d' }
if ($krotkie) { Write-Warning "Sciezki w formacie 8.3 (np. SEBAST~1) blokuja zapis w claude -p. Uzyj pelnych sciezek: $($krotkie -join ', ')" }
$kolejka = New-Object System.Collections.Queue
foreach ($j in $jednostki) {
    $nazwa = Split-Path $j -Leaf
    $zn = Get-Znacznik $nazwa
    $skrot = Get-Skrot $j
    $bylBlad = Test-Path -LiteralPath (Get-ZnacznikBledu $nazwa)
    if ($bylBlad) {
        Write-Host "ponawiam (poprzedni przebieg nieudany): $j"
        if (Test-Path -LiteralPath $zn) { Remove-Item -LiteralPath $zn }
        $kolejka.Enqueue($j)
    } elseif ($skrot -ne "" -and (Test-Path -LiteralPath $zn) -and ((Get-Content -Raw -LiteralPath $zn).Trim() -eq $skrot)) {
        Write-Host "pomijam (sprawdzone, wynik bez zmian): $j"
    } elseif (Test-Gotowe $j) {
        Set-Content -LiteralPath $zn -Value $skrot -Encoding ASCII
        Write-Host "pomijam (gotowe, sprawdzone teraz): $j"
    } else {
        if (Test-Path -LiteralPath $zn) { Remove-Item -LiteralPath $zn }
        $kolejka.Enqueue($j)
    }
}
$budzetOpis = if ($Budzet -gt 0) { "{0:N0}" -f $Budzet } else { "brak" }
Write-Host ("Do zrobienia: {0} | model {1}/{2} | doradca {5} | rownolegle {3} | tryb {4} | budzet {6}" -f $kolejka.Count, $Model, $Effort, $Rownolegle, $(if ($Pelny) { "pelny" } else { "lekki (safe-mode)" }), $Doradca, $budzetOpis)

$aktywne = @{}
$start = Get-Date
$zuzyte = [int64]0; $skonczone = 0; $koszt = 0.0; $wiersze = @(); $wstrzymane = $false
while (($kolejka.Count -gt 0 -and -not $wstrzymane) -or $aktywne.Count -gt 0) {
    while ($kolejka.Count -gt 0 -and $aktywne.Count -lt $Rownolegle -and -not $wstrzymane) {
        if ($Budzet -gt 0 -and $skonczone -gt 0) {
            $srednia = $zuzyte / $skonczone
            if ($zuzyte + $srednia * ($aktywne.Count + 1) -gt $Budzet) {
                $wstrzymane = $true
                Write-Host ("{0:HH:mm:ss} BUDZET: zuzyte {1:N0} z {2:N0} (srednio {3:N0} na jednostke) - nie startuje nowych; czekam na trwajace ({4})" -f (Get-Date), $zuzyte, $Budzet, $srednia, $aktywne.Count)
                break
            }
        }
        $j = $kolejka.Dequeue()
        $nazwa = Split-Path $j -Leaf
        $prompt = $szablon.Replace("{JEDNOSTKA}", (Resolve-Path -LiteralPath $j).Path)
        $pf = Join-Path $Log "$nazwa.prompt.txt"
        Set-Content -LiteralPath $pf -Value $prompt -Encoding UTF8
        $out = Join-Path $Log "$nazwa.json"
        $err = Join-Path $Log "$nazwa.err.txt"
        if (Test-Path -LiteralPath $out) { Remove-Item -LiteralPath $out }
        $przed = Get-Chronione $j
        $cmd = "Get-Content -Raw -Encoding UTF8 '$pf' | claude -p $trybFlagi--model $Model --effort $Effort --permission-mode acceptEdits --allowedTools '$narzCsv' --output-format json"
        $p = Start-Process powershell -ArgumentList "-NoProfile", "-Command", $cmd -RedirectStandardOutput $out -RedirectStandardError $err -WindowStyle Hidden -PassThru
        $aktywne[$p.Id] = @{ P = $p; J = $j; T = Get-Date; Out = $out; Przed = $przed }
        Write-Host ("{0:HH:mm:ss} START {1}" -f (Get-Date), $nazwa)
    }
    Start-Sleep -Seconds 5
    foreach ($id in @($aktywne.Keys)) {
        $a = $aktywne[$id]
        if ($a.P.HasExited) {
            $nazwa = Split-Path $a.J -Leaf
            $w = Get-Wynik $a.Out
            $powod = ""
            if ($null -eq $w) { $powod = "brak wyniku JSON claude -p" }
            elseif ($w.blad) { $powod = "claude -p zakonczyl sie bledem (np. limit)" }
            $zmiany = Get-ZmianyChronionych $a.Przed $a.J
            if ($powod -eq "" -and $zmiany.Count -gt 0) { $powod = "zmienione ustawienia kontroli: $($zmiany -join ', ')" }
            if ($powod -eq "" -and -not (Test-Gotowe $a.J)) { $powod = "wynik nie przeszedl kontroli ($Gotowe)" }
            $znB = Get-ZnacznikBledu $nazwa
            if ($powod -eq "") {
                Set-Content -LiteralPath (Get-Znacznik $nazwa) -Value (Get-Skrot $a.J) -Encoding ASCII
                if (Test-Path -LiteralPath $znB) { Remove-Item -LiteralPath $znB }
            } else {
                Set-Content -LiteralPath $znB -Value $powod -Encoding UTF8
            }
            if ($null -ne $w) { $zuzyte += $w.tokeny; $koszt += $w.koszt }
            $skonczone++
            $wiersze += [pscustomobject]@{ jednostka = $nazwa; tokeny = $(if ($w) { $w.tokeny } else { 0 }); tury = $(if ($w) { $w.tury } else { 0 }); ok = ($powod -eq ""); powod = $powod }
            $min = ((Get-Date) - $a.T).TotalMinutes
            $stan = if ($powod -eq "") { "OK  " } else { "BLAD" }
            $dopisek = if ($powod -ne "") { " - $powod" } else { "" }
            Write-Host ("{0:HH:mm:ss} {1} {2} ({3:N1} min){4}" -f (Get-Date), $stan, $nazwa, $min, $dopisek)
            $aktywne.Remove($id)
        }
    }
}

# podsumowanie tylko z jednostek tego uruchomienia
$wiersze | ConvertTo-Json | Set-Content -Encoding UTF8 (Join-Path $Log "podsumowanie.json")
$okLiczba = @($wiersze | Where-Object { $_.ok }).Count
Write-Host ("KONIEC: {0} uruchomionych, {1} OK | tokeny razem {2:N0} | czas {3:N0} min" -f $wiersze.Count, $okLiczba, $zuzyte, ((Get-Date) - $start).TotalMinutes)
if ($kolejka.Count -gt 0) { Write-Host ("Wstrzymane przez budzet: {0} jednostek czeka. Uruchom ponownie (pominie gotowe), np. z wiekszym -Budzet." -f $kolejka.Count) }
