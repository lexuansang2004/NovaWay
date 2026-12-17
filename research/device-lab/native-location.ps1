param([Parameter(Mandatory=$true)][string]$OutputFile)
$ErrorActionPreference='Stop'
if(Test-Path -LiteralPath $OutputFile){throw 'Fresh evidence file required'}
$record=[ordered]@{scope='Passive Windows provider diagnostic; no coordinates exported';requestAccessCalled=$false;settingsChanged=$false;result='INCONCLUSIVE';accuracyM=$null;speedKmh=$null;source=$null;ageMs=$null;positionStatus=$null;errorType=$null;hresult=$null}
$geo=$null;$operation=$null
try {
 Add-Type -AssemblyName System.Runtime.WindowsRuntime
 $geo=New-Object Windows.Devices.Geolocation.Geolocator
 $geo.DesiredAccuracy=[Windows.Devices.Geolocation.PositionAccuracy]::High
 $record.positionStatus=[string]$geo.LocationStatus
 $operation=$geo.GetGeopositionAsync([TimeSpan]::Zero,[TimeSpan]::FromSeconds(30))
 $asTask=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {$_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1} | Select-Object -First 1
 $positionType=[Windows.Devices.Geolocation.Geoposition,Windows.Devices.Geolocation,ContentType=WindowsRuntime]
 $task=$asTask.MakeGenericMethod($positionType).Invoke($null,@($operation))
 if(-not $task.Wait(35000)){ $operation.Cancel();throw 'Bounded request timed out' }
 $position=$task.Result;$coord=$position.Coordinate
 $record.accuracyM=[double]$coord.Accuracy
 if($null -ne $coord.Speed -and [double]$coord.Speed -ge 0 -and [double]$coord.Speed -le 100){$record.speedKmh=[double]$coord.Speed*3.6}
 $record.source=[string]$coord.PositionSource
 $record.ageMs=[Math]::Max(0,([DateTimeOffset]::UtcNow-$coord.Timestamp).TotalMilliseconds)
 $record.positionStatus=[string]$geo.LocationStatus
 $record.result='DATA_RECEIVED_NOT_GROUND_TRUTH'
} catch {
 $record.errorType=$_.Exception.GetType().FullName
 $record.hresult=$_.Exception.HResult
 if($geo){$record.positionStatus=[string]$geo.LocationStatus}
} finally {
 $position=$null;$coord=$null;$task=$null;$operation=$null;$geo=$null
 $json=$record|ConvertTo-Json
 [IO.File]::WriteAllText([IO.Path]::GetFullPath($OutputFile),$json)
 Write-Output $json
}
