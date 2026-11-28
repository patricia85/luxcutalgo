import type { DetectorSettings } from '../types/chart';

export type PineScriptKind = 'indicator' | 'strategy';

function mapModeLabel(mode: DetectorSettings['mode']): string {
  if (mode === 'wick') return 'Wicks';
  if (mode === 'shaved') return 'Shaved';
  return 'All';
}

function mapDirectionLabel(dir: DetectorSettings['directionFilter']): string {
  if (dir === 'upper') return 'Upper';
  if (dir === 'lower') return 'Lower';
  return 'Both';
}

function mapMitigationLabel(rule: DetectorSettings['mitigationRule']): string {
  return rule === 'midpoint_touch' ? '50% Equilibrium (CE)' : 'Full Wick Fill';
}

function boolStr(value: boolean): string {
  return value ? 'true' : 'false';
}

export function generatePineScript(
  settings: DetectorSettings,
  kind: PineScriptKind = 'indicator'
): string {
  const modeDefault = mapModeLabel(settings.mode);
  const sideDefault = mapDirectionLabel(settings.directionFilter);
  const mitDefault = mapMitigationLabel(settings.mitigationRule);

  const headerBlock =
    kind === 'indicator'
      ? `//@version=5
indicator("AurumCut — XAU/USD Haircut Zones", shorttitle="AurumCut", overlay=true, max_boxes_count=500, max_lines_count=500, max_labels_count=500)`
      : `//@version=5
strategy("AurumCut — XAU/USD Haircut Strategy", shorttitle="AurumCut Strat", overlay=true, initial_capital=10000, default_qty_type=strategy.percent_of_equity, default_qty_value=10, pyramiding=1, max_boxes_count=500, max_lines_count=500, max_labels_count=500)`;

  const strategyInputs =
    kind === 'strategy'
      ? `
// === Strategy Execution Inputs ===
tradeWicks      = input.bool(true, "Trade Wick Reversals (Red / Yellow)", group="Strategy Rules")
tradeShaved     = input.bool(true, "Trade Shaved Continuation (Purple / Cyan)", group="Strategy Rules")
rrTarget        = input.float(2.0, "Take Profit (Risk : Reward)", minval=0.5, maxval=6.0, step=0.25, group="Strategy Rules")
slBufferDollars = input.float(0.50, "Stop Loss Buffer ($)", minval=0.05, maxval=10.0, step=0.05, group="Strategy Rules")
`
      : '';

  const tailSection =
    kind === 'indicator'
      ? `
// === Candle Markers ===
plotshape(showShapes and isUpperWick, title="Upper Wick Cut", style=shape.triangledown, location=location.abovebar, color=colUpperWick, size=size.tiny, text="UW", textcolor=colUpperWick)
plotshape(showShapes and isLowerWick, title="Lower Wick Cut", style=shape.triangleup, location=location.belowbar, color=colLowerWick, size=size.tiny, text="LW", textcolor=colLowerWick)
plotshape(showShapes and isShavedHigh, title="Shaved High", style=shape.square, location=location.abovebar, color=colShavedHigh, size=size.tiny, text="SH", textcolor=colShavedHigh)
plotshape(showShapes and isShavedLow, title="Shaved Low", style=shape.square, location=location.belowbar, color=colShavedLow, size=size.tiny, text="SL", textcolor=colShavedLow)

// === TradingView Alerts ===
alertcondition(isUpperWick, title="Upper Wick Cut (Red)", message="AurumCut: Upper Wick Haircut detected on {{ticker}} ({{interval}}) at {{high}}")
alertcondition(isLowerWick, title="Lower Wick Cut (Yellow)", message="AurumCut: Lower Wick Haircut detected on {{ticker}} ({{interval}}) at {{low}}")
alertcondition(isShavedHigh, title="Shaved High (Purple)", message="AurumCut: Shaved High bearish candle detected on {{ticker}} ({{interval}}) at {{high}}")
alertcondition(isShavedLow, title="Shaved Low (Cyan-Blue)", message="AurumCut: Shaved Low bullish candle detected on {{ticker}} ({{interval}}) at {{low}}")
alertcondition(isUpperWick or isLowerWick or isShavedHigh or isShavedLow, title="Any Haircut Zone Formed", message="AurumCut: New Haircut Zone formed on {{ticker}} ({{interval}})")
alertcondition(anyMitigatedNow, title="Haircut Zone Mitigated", message="AurumCut: A Haircut Zone was mitigated on {{ticker}} ({{interval}})")`
      : `
// === Candle Markers ===
plotshape(showShapes and isUpperWick, title="Upper Wick Cut", style=shape.triangledown, location=location.abovebar, color=colUpperWick, size=size.tiny, text="UW", textcolor=colUpperWick)
plotshape(showShapes and isLowerWick, title="Lower Wick Cut", style=shape.triangleup, location=location.belowbar, color=colLowerWick, size=size.tiny, text="LW", textcolor=colLowerWick)
plotshape(showShapes and isShavedHigh, title="Shaved High", style=shape.square, location=location.abovebar, color=colShavedHigh, size=size.tiny, text="SH", textcolor=colShavedHigh)
plotshape(showShapes and isShavedLow, title="Shaved Low", style=shape.square, location=location.belowbar, color=colShavedLow, size=size.tiny, text="SL", textcolor=colShavedLow)

// === Strategy Execution ===
longSignal  = (tradeWicks and isLowerWick) or (tradeShaved and isShavedLow)
shortSignal = (tradeWicks and isUpperWick) or (tradeShaved and isShavedHigh)

if barstate.isconfirmed
    if longSignal and strategy.position_size <= 0
        float longSl   = low - slBufferDollars
        float longRisk = math.max(close - longSl, syminfo.mintick * 10)
        float longTp   = close + longRisk * rrTarget
        strategy.entry("Haircut Long", strategy.long)
        strategy.exit("Long Exit", from_entry="Haircut Long", stop=longSl, limit=longTp)
    if shortSignal and strategy.position_size >= 0
        float shortSl   = high + slBufferDollars
        float shortRisk = math.max(shortSl - close, syminfo.mintick * 10)
        float shortTp   = close - shortRisk * rrTarget
        strategy.entry("Haircut Short", strategy.short)
        strategy.exit("Short Exit", from_entry="Haircut Short", stop=shortSl, limit=shortTp)`;

  return `${headerBlock}

// ============================================================================
// AurumCut — XAU/USD Haircut Zones (Pine Script v5)
// Mirrors AurumCut detection rules:
//   - Upper Wick Cut : Red (#EF4444)
//   - Lower Wick Cut : Yellow (#FACC15)
//   - Shaved High    : Purple (#A855F7) — Flat-Top Bearish institutional edge
//   - Shaved Low     : Cyan-Blue (#06B6D4) — Flat-Bottom Bullish institutional edge
// ============================================================================

// === Detection Rules ===
modeInput         = input.string("${modeDefault}", "Haircut Type", options=["All", "Wicks", "Shaved"], group="Detection Rules")
sideInput         = input.string("${sideDefault}", "Candle Side", options=["Both", "Upper", "Lower"], group="Detection Rules")
wickBodyRatio     = input.float(${settings.wickBodyRatio.toFixed(2)}, "Wick / Body Ratio", minval=0.35, maxval=2.50, step=0.05, group="Detection Rules")
minWickDollars    = input.float(${settings.minWickDollars.toFixed(2)}, "Min Wick Span ($)", minval=0.10, maxval=50.0, step=0.50, group="Detection Rules")
shavedTolDollars  = input.float(${settings.shavedToleranceDollars.toFixed(2)}, "Shaved Tolerance ($)", minval=0.01, maxval=5.00, step=0.05, group="Detection Rules")
minShavedRange    = input.float(${settings.minShavedRangeDollars.toFixed(2)}, "Min Shaved Range ($)", minval=0.50, maxval=50.0, step=0.50, group="Detection Rules")
shavedBandDollars = input.float(${settings.shavedEdgeBandDollars.toFixed(2)}, "Shaved Edge Band ($)", minval=0.20, maxval=10.0, step=0.10, group="Detection Rules")

// === Mitigation & Display ===
mitigationRule   = input.string("${mitDefault}", "Mitigation Criteria", options=["Full Wick Fill", "50% Equilibrium (CE)"], group="Mitigation & Display")
showMitigated    = input.bool(${boolStr(settings.showMitigated)}, "Show Mitigated Zones", group="Mitigation & Display")
showMidpointCE   = input.bool(${boolStr(settings.showMidpointCE)}, "50% Midpoint Line (CE)", group="Mitigation & Display")
stopAtMitigation = input.bool(${boolStr(settings.stopAtMitigation)}, "Trim Box at Mitigation", group="Mitigation & Display")
extendRightBars  = input.int(20, "Active Zone Extension (Bars)", minval=2, maxval=100, group="Mitigation & Display")
showShapes       = input.bool(true, "Show Candle Markers", group="Mitigation & Display")
maxZonesStored   = input.int(300, "Max Stored Zones", minval=20, maxval=450, group="Mitigation & Display")

// === Zone Colors ===
colUpperWick  = input.color(color.rgb(239, 68, 68), "Upper Wick (Red)", group="Colors")
colLowerWick  = input.color(color.rgb(250, 204, 21), "Lower Wick (Yellow)", group="Colors")
colShavedHigh = input.color(color.rgb(168, 85, 247), "Shaved High (Purple)", group="Colors")
colShavedLow  = input.color(color.rgb(6, 182, 212), "Shaved Low (Cyan-Blue)", group="Colors")
${strategyInputs}
// === Candle Geometry ===
float bodyTop    = math.max(open, close)
float bodyBottom = math.min(open, close)
float bodySize   = math.max(bodyTop - bodyBottom, syminfo.mintick)
float totalRange = math.max(high - low, syminfo.mintick)
float upperWick  = math.max(0.0, high - bodyTop)
float lowerWick  = math.max(0.0, bodyBottom - low)

bool allowWick   = modeInput == "All" or modeInput == "Wicks"
bool allowShaved = modeInput == "All" or modeInput == "Shaved"
bool allowUpper  = sideInput == "Both" or sideInput == "Upper"
bool allowLower  = sideInput == "Both" or sideInput == "Lower"

bool isBearish   = close <= open
bool isBullish   = close >= open
float shavedBand = math.max(0.20, math.min(shavedBandDollars, totalRange * 0.45))

bool isUpperWick  = barstate.isconfirmed and allowWick and allowUpper and upperWick >= minWickDollars and (upperWick / bodySize) >= wickBodyRatio
bool isLowerWick  = barstate.isconfirmed and allowWick and allowLower and lowerWick >= minWickDollars and (lowerWick / bodySize) >= wickBodyRatio
bool isShavedHigh = barstate.isconfirmed and allowShaved and allowUpper and isBearish and totalRange >= minShavedRange and upperWick <= shavedTolDollars
bool isShavedLow  = barstate.isconfirmed and allowShaved and allowLower and isBullish and totalRange >= minShavedRange and lowerWick <= shavedTolDollars

// === Zone Storage ===
var array<box>   zBoxes    = array.new_box()
var array<line>  zLines    = array.new_line()
var array<bool>  zIsUpper  = array.new_bool()
var array<float> zLow      = array.new_float()
var array<float> zHigh     = array.new_float()
var array<bool>  zActive   = array.new_bool()
var array<color> zColor    = array.new_color()
var array<int>   zStartBar = array.new_int()

f_addZone(float pLow, float pHigh, bool isUpper, color baseCol) =>
    if array.size(zBoxes) >= maxZonesStored
        box oldBox = array.shift(zBoxes)
        line oldLine = array.shift(zLines)
        box.delete(oldBox)
        if not na(oldLine)
            line.delete(oldLine)
        array.shift(zIsUpper)
        array.shift(zLow)
        array.shift(zHigh)
        array.shift(zActive)
        array.shift(zColor)
        array.shift(zStartBar)

    float mid = (pLow + pHigh) * 0.5
    box b = box.new(left=bar_index, top=pHigh, right=bar_index + extendRightBars, bottom=pLow, border_color=color.new(baseCol, 10), border_width=1, border_style=line.style_solid, bgcolor=color.new(baseCol, 72))
    line l = na
    if showMidpointCE
        l := line.new(x1=bar_index, y1=mid, x2=bar_index + extendRightBars, y2=mid, xloc=xloc.bar_index, color=color.new(baseCol, 20), style=line.style_dotted, width=1)

    array.push(zBoxes, b)
    array.push(zLines, l)
    array.push(zIsUpper, isUpper)
    array.push(zLow, pLow)
    array.push(zHigh, pHigh)
    array.push(zActive, true)
    array.push(zColor, baseCol)
    array.push(zStartBar, bar_index)

// === Update Mitigation & Extend Active Zones ===
bool anyMitigatedNow = false
int count = array.size(zBoxes)
if count > 0
    for idx = count - 1 to 0
        bool active = array.get(zActive, idx)
        if active
            int startBar = array.get(zStartBar, idx)
            box b        = array.get(zBoxes, idx)
            line l       = array.get(zLines, idx)
            bool isUp    = array.get(zIsUpper, idx)
            float pLow   = array.get(zLow, idx)
            float pHigh  = array.get(zHigh, idx)
            float mid    = (pLow + pHigh) * 0.5
            color baseC  = array.get(zColor, idx)

            bool mitigated = false
            if bar_index > startBar
                if isUp
                    float upTarget = mitigationRule == "Full Wick Fill" ? pHigh : mid
                    mitigated := high >= upTarget
                else
                    float dnTarget = mitigationRule == "Full Wick Fill" ? pLow : mid
                    mitigated := low <= dnTarget

            if mitigated
                anyMitigatedNow := true
                if not showMitigated
                    box.delete(b)
                    if not na(l)
                        line.delete(l)
                    array.remove(zBoxes, idx)
                    array.remove(zLines, idx)
                    array.remove(zIsUpper, idx)
                    array.remove(zLow, idx)
                    array.remove(zHigh, idx)
                    array.remove(zActive, idx)
                    array.remove(zColor, idx)
                    array.remove(zStartBar, idx)
                else
                    array.set(zActive, idx, false)
                    if stopAtMitigation
                        box.set_right(b, bar_index)
                        if not na(l)
                            line.set_x2(l, bar_index)
                    else
                        box.set_right(b, bar_index + extendRightBars)
                        if not na(l)
                            line.set_x2(l, bar_index + extendRightBars)
                    box.set_bgcolor(b, color.new(baseC, 84))
                    box.set_border_color(b, color.new(baseC, 45))
                    box.set_border_style(b, line.style_dashed)
                    if not na(l)
                        line.set_color(l, color.new(baseC, 55))
            else
                box.set_right(b, bar_index + extendRightBars)
                if not na(l)
                    line.set_x2(l, bar_index + extendRightBars)

// === Create Newly Confirmed Haircut Zones ===
if isUpperWick
    f_addZone(bodyTop, high, true, colUpperWick)
if isLowerWick
    f_addZone(low, bodyBottom, false, colLowerWick)
if isShavedHigh
    f_addZone(high - shavedBand, high, true, colShavedHigh)
if isShavedLow
    f_addZone(low, low + shavedBand, false, colShavedLow)
${tailSection}
`;
}
