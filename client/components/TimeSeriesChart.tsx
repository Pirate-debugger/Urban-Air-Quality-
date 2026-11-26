export interface ChartSeries {
  readonly id: string;
  readonly label: string;
  readonly color: string;
  readonly strokeDasharray?: string;
  readonly values: readonly number[];
}

export interface ChartThreshold {
  readonly value: number;
  readonly label: string;
  readonly color: string;
  readonly strokeDasharray?: string;
}

interface TimeSeriesChartProps {
  ariaLabel: string;
  xValues: readonly number[];
  xMin: number;
  xMax: number;
  xTicks: ReadonlyArray<{ readonly value: number; readonly label: string }>;
  series: readonly ChartSeries[];
  threshold?: ChartThreshold;
  yAxisUnitLabel: string;
  yMaxFloor?: number;
}

const CHART_WIDTH = 680;
const CHART_HEIGHT = 220;
const PAD_LEFT = 46;
const PAD_RIGHT = 18;
const PAD_TOP = 16;
const PAD_BOTTOM = 30;
const INNER_WIDTH = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
const INNER_HEIGHT = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

function toPlotX(xVal: number, xMin: number, xMax: number): number {
  const span = Math.max(1, xMax - xMin);
  return PAD_LEFT + ((xVal - xMin) / span) * INNER_WIDTH;
}

function toPlotY(yVal: number, yMax: number): number {
  return CHART_HEIGHT - PAD_BOTTOM - (Math.max(0, yVal) / Math.max(1, yMax)) * INNER_HEIGHT;
}

function buildPolylinePoints(
  xValues: readonly number[],
  yValues: readonly number[],
  xMin: number,
  xMax: number,
  yMax: number,
): string {
  return xValues
    .map((xVal, idx) => {
      const yVal = yValues.at(idx) ?? 0;
      return `${toPlotX(xVal, xMin, xMax).toFixed(1)},${toPlotY(yVal, yMax).toFixed(1)}`;
    })
    .join(' ');
}

/**
 * Shared accessible SVG time-series line chart with pattern-differentiated legend swatches.
 */
export function TimeSeriesChart({
  ariaLabel,
  xValues,
  xMin,
  xMax,
  xTicks,
  series,
  threshold,
  yAxisUnitLabel,
  yMaxFloor = 50,
}: TimeSeriesChartProps) {
  const allValues = series.flatMap((s) => s.values);
  if (threshold) {
    allValues.push(threshold.value * 1.2);
  }
  const yMax = Math.max(yMaxFloor, ...allValues);
  const yMid = Math.round(yMax / 2);
  const yTop = Math.round(yMax);
  const yZero = CHART_HEIGHT - PAD_BOTTOM;

  return (
    <div>
      <ul className="chart-legend" aria-label="Chart series legend">
        {series.map((s) => (
          <li key={s.id} className="chart-legend-item">
            <svg width="26" height="10" aria-hidden="true">
              <line
                x1="0"
                y1="5"
                x2="26"
                y2="5"
                stroke={s.color}
                strokeWidth="3"
                strokeDasharray={s.strokeDasharray}
              />
            </svg>
            <span>{s.label}</span>
          </li>
        ))}
        {threshold && (
          <li className="chart-legend-item">
            <svg width="26" height="10" aria-hidden="true">
              <line
                x1="0"
                y1="5"
                x2="26"
                y2="5"
                stroke={threshold.color}
                strokeWidth="2.5"
                strokeDasharray={threshold.strokeDasharray ?? '4 4'}
              />
            </svg>
            <span>{threshold.label}</span>
          </li>
        )}
      </ul>

      <svg viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} className="chart-svg" role="img" aria-label={ariaLabel}>
        <line x1={PAD_LEFT} y1={PAD_TOP} x2={PAD_LEFT} y2={yZero} stroke="#94a3b8" strokeWidth="1" />
        <line
          x1={PAD_LEFT}
          y1={yZero}
          x2={CHART_WIDTH - PAD_RIGHT}
          y2={yZero}
          stroke="#94a3b8"
          strokeWidth="1"
        />

        {[0, yMid, yTop].map((tickVal) => {
          const yCoord = toPlotY(tickVal, yMax);
          return (
            <g key={tickVal}>
              <line
                x1={PAD_LEFT}
                y1={yCoord}
                x2={CHART_WIDTH - PAD_RIGHT}
                y2={yCoord}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text x={PAD_LEFT - 6} y={yCoord + 4} textAnchor="end" fontSize="11" fill="#475569">
                {tickVal}
              </text>
            </g>
          );
        })}

        <text x={PAD_LEFT + 6} y={PAD_TOP + 2} fontSize="10" fill="#475569">
          {yAxisUnitLabel}
        </text>

        {threshold && (
          <>
            <line
              x1={PAD_LEFT}
              y1={toPlotY(threshold.value, yMax)}
              x2={CHART_WIDTH - PAD_RIGHT}
              y2={toPlotY(threshold.value, yMax)}
              stroke={threshold.color}
              strokeWidth="2"
              strokeDasharray={threshold.strokeDasharray ?? '4 4'}
            />
            <text
              x={CHART_WIDTH - PAD_RIGHT}
              y={toPlotY(threshold.value, yMax) - 5}
              textAnchor="end"
              fontSize="11"
              fontWeight="600"
              fill={threshold.color}
            >
              {threshold.label}
            </text>
          </>
        )}

        {series.map((s) => (
          <polyline
            key={s.id}
            fill="none"
            stroke={s.color}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={s.strokeDasharray}
            points={buildPolylinePoints(xValues, s.values, xMin, xMax, yMax)}
          />
        ))}

        {xTicks.map((tick) => (
          <text
            key={tick.label}
            x={toPlotX(tick.value, xMin, xMax)}
            y={CHART_HEIGHT - 8}
            textAnchor="middle"
            fontSize="11"
            fill="#475569"
          >
            {tick.label}
          </text>
        ))}
      </svg>
    </div>
  );
}
