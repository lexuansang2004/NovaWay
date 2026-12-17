param([Parameter(Mandatory=$true)][string]$OutputFile)
$ErrorActionPreference='Stop'
if(Test-Path -LiteralPath $OutputFile){throw 'Fresh evidence file required'}
$repoRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$target=[IO.Path]::GetFullPath($OutputFile)
if($target.StartsWith($repoRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Evidence must stay outside Git'}
$record=[ordered]@{scope='Actual stationary Windows location series, not travel calibration';result='INCONCLUSIVE';sourceCounts=@{};samples=0;accuracyMinM=$null;accuracyMaxM=$null;goodAccuracySamples=0;knownSpeedSamples=0;nativeSpeedMinKmh=$null;nativeSpeedMaxKmh=$null;maxRelativeJitterM=$null;uniqueMeasurementTimestamps=0;settingsChanged=$false;errors=@()}
$points=New-Object 'System.Collections.Generic.List[object]';$geo=$null;$operation=$null;$started=[DateTime]::UtcNow
try {
 Add-Type -AssemblyName System.Runtime.WindowsRuntime
 $geo=New-Object Windows.Devices.Geolocation.Geolocator
 $geo.DesiredAccuracy=[Windows.Devices.Geolocation.PositionAccuracy]::High
 $asTask=[System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object {$_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1}|Select-Object -First 1
 $type=[Windows.Devices.Geolocation.Geoposition,Windows.Devices.Geolocation,ContentType=WindowsRuntime]
 for($index=0;$index -lt 5 -and ([DateTime]::UtcNow-$started).TotalSeconds -lt 40;$index++){
  try{
   $remaining=[Math]::Max(1,[Math]::Min(10,40-([DateTime]::UtcNow-$started).TotalSeconds))
   $operation=$geo.GetGeopositionAsync([TimeSpan]::Zero,[TimeSpan]::FromSeconds($remaining))
   $task=$asTask.MakeGenericMethod($type).Invoke($null,@($operation))
   if(-not $task.Wait([int](($remaining+1)*1000))){$operation.Cancel();throw 'Bounded timeout'}
   $coord=$task.Result.Coordinate
   $age=([DateTimeOffset]::UtcNow-$coord.Timestamp).TotalMilliseconds
   if($age -gt 15000 -or $age -lt -1000){$record.errors+=@('STALE_SAMPLE');continue}
   $point=[pscustomobject]@{Latitude=[double]$coord.Latitude;Longitude=[double]$coord.Longitude;Accuracy=[double]$coord.Accuracy;Speed=$coord.Speed;Source=[string]$coord.PositionSource;Time=$coord.Timestamp.ToUnixTimeMilliseconds()}
   [void]$points.Add($point)
   if($index -lt 4){Start-Sleep -Seconds 2}
  }catch{$record.errors+=@($_.Exception.GetType().FullName)}
 }
 $record.samples=$points.Count
 if($points.Count -gt 0){
  $record.result='STATIONARY_DATA_RECEIVED_NOT_TRAVEL_PASS'
  $record.accuracyMinM=($points|Measure-Object Accuracy -Minimum).Minimum;$record.accuracyMaxM=($points|Measure-Object Accuracy -Maximum).Maximum
  $record.goodAccuracySamples=@($points|Where-Object {$_.Accuracy -le 50}).Count
  $speed=@($points|Where-Object {$_.Accuracy -le 50 -and $null -ne $_.Speed -and [double]$_.Speed -ge 0 -and [double]$_.Speed -le 100}|ForEach-Object {[double]$_.Speed*3.6})
  $record.knownSpeedSamples=$speed.Count
  if($speed.Count){$record.nativeSpeedMinKmh=($speed|Measure-Object -Minimum).Minimum;$record.nativeSpeedMaxKmh=($speed|Measure-Object -Maximum).Maximum}
  foreach($p in $points){if(!$record.sourceCounts.ContainsKey($p.Source)){$record.sourceCounts[$p.Source]=0};$record.sourceCounts[$p.Source]++}
  $maxDistance=0.0;$first=$points[0];$rad=[Math]::PI/180
  foreach($p in $points){$a=[Math]::Pow([Math]::Sin(($p.Latitude-$first.Latitude)*$rad/2),2)+[Math]::Cos($first.Latitude*$rad)*[Math]::Cos($p.Latitude*$rad)*[Math]::Pow([Math]::Sin(($p.Longitude-$first.Longitude)*$rad/2),2);$d=6371000*2*[Math]::Asin([Math]::Sqrt([Math]::Min(1,[Math]::Max(0,$a))));$maxDistance=[Math]::Max($maxDistance,$d)}
  $record.maxRelativeJitterM=$maxDistance;$record.uniqueMeasurementTimestamps=@($points|Select-Object -ExpandProperty Time -Unique).Count
 }
} catch {$record.errors+=@($_.Exception.GetType().FullName)}
finally {
 $points.Clear();$point=$null;$first=$null;$p=$null;$coord=$null;$task=$null;$operation=$null;$geo=$null
 $record.elapsedSeconds=([DateTime]::UtcNow-$started).TotalSeconds
 $json=$record|ConvertTo-Json -Depth 4;[IO.File]::WriteAllText($target,$json);Write-Output $json
}
