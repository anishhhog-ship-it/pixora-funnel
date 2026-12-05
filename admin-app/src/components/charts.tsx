import { useState } from 'react';
import { LayoutChangeEvent, Text, View } from 'react-native';
import Svg, { Defs, G, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { colors, type } from '@/theme';

interface Series { values: number[]; color: string; fill?: boolean; dashed?: boolean }

function smoothPath(points: [number, number][]): string {
  if (!points.length) return '';
  if (points.length === 1) return `M${points[0][0]},${points[0][1]}`;
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const cx = (x0 + x1) / 2;
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  return d;
}

/** Smooth line chart (one or more series on the same scale). */
export function LineChart({ series, height = 150, startLabel, endLabel }: { series: Series[]; height?: number; startLabel?: string; endLabel?: string }) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  const n = Math.max(...series.map((x) => x.values.length), 0);
  const max = Math.max(1, ...series.flatMap((x) => x.values));
  const pad = 6;
  const h = height;
  const xy = (values: number[]) => values.map((v, i) => [n <= 1 ? width / 2 : (i * width) / (n - 1), pad + (1 - v / max) * (h - pad * 2)] as [number, number]);

  return (
    <View onLayout={onLayout}>
      {width > 0 && n > 0 && (
        <Svg width={width} height={h}>
          <Defs>
            {series.map((x, i) => (
              <LinearGradient key={i} id={`g${i}`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={x.color} stopOpacity={0.22} />
                <Stop offset="1" stopColor={x.color} stopOpacity={0} />
              </LinearGradient>
            ))}
          </Defs>
          {[0.25, 0.5, 0.75].map((f) => (
            <Line key={f} x1={0} x2={width} y1={pad + f * (h - pad * 2)} y2={pad + f * (h - pad * 2)} stroke={colors.chartGrid} strokeWidth={1} />
          ))}
          <Line x1={0} x2={width} y1={h - pad} y2={h - pad} stroke={colors.border} strokeWidth={1} />
          {series.map((x, i) => {
            const pts = xy(x.values);
            const line = smoothPath(pts);
            return (
              <G key={i}>
                {x.fill && pts.length > 1 && <Path d={`${line} L${pts[pts.length - 1][0]},${h - pad} L${pts[0][0]},${h - pad} Z`} fill={`url(#g${i})`} />}
                <Path d={line} stroke={x.color} strokeWidth={2.2} fill="none" strokeDasharray={x.dashed ? '5 5' : undefined} strokeLinecap="round" />
              </G>
            );
          })}
        </Svg>
      )}
      {(startLabel || endLabel) && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
          <Text style={type.tiny}>{startLabel}</Text>
          <Text style={type.tiny}>{endLabel}</Text>
        </View>
      )}
    </View>
  );
}

/** Tiny trend line for stat tiles. */
export function Sparkline({ values, color = colors.green, width = 80, height = 28 }: { values: number[]; color?: string; width?: number; height?: number }) {
  if (values.length < 2) return <View style={{ width, height }} />;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => [(i * width) / (values.length - 1), 2 + (1 - v / max) * (height - 4)] as [number, number]);
  return (
    <Svg width={width} height={height}>
      <Path d={smoothPath(pts)} stroke={color} strokeWidth={1.8} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

/** Horizontal bars for a step-by-step funnel, with the % kept at each step. */
export function FunnelBars({ steps }: { steps: { label: string; value: number; hint?: string; highlight?: boolean }[] }) {
  const max = Math.max(1, ...steps.map((s) => s.value));
  return (
    <View style={{ gap: 12 }}>
      {steps.map((step, i) => {
        const prev = i > 0 ? steps[i - 1].value : 0;
        const rate = i > 0 && prev > 0 ? Math.round((step.value / prev) * 1000) / 10 : null;
        return (
          <View key={step.label}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 5 }}>
              <Text style={[type.body, { fontSize: 14, color: colors.subdued, flex: 1 }]} numberOfLines={1}>{step.label}</Text>
              <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] }}>{Math.round(step.value).toLocaleString('en-IN')}</Text>
              {rate !== null && <Text style={{ width: 58, textAlign: 'right', fontSize: 12, color: colors.faint }}>{rate}%</Text>}
              {rate === null && i > 0 && <Text style={{ width: 58, textAlign: 'right', fontSize: 12, color: colors.faint }}>—</Text>}
              {i === 0 && <View style={{ width: 58 }} />}
            </View>
            <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.bg, overflow: 'hidden' }}>
              <View style={{ width: `${Math.max(step.value > 0 ? 2 : 0, (step.value / max) * 100)}%`, height: '100%', borderRadius: 5, backgroundColor: step.highlight ? colors.green : colors.black }} />
            </View>
            {step.hint ? <Text style={[type.tiny, { marginTop: 4 }]}>{step.hint}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

/** One stacked bar split into parts (used for traffic sources). */
export function SplitBar({ parts }: { parts: { value: number; color: string }[] }) {
  const total = parts.reduce((t, p) => t + p.value, 0) || 1;
  return (
    <View style={{ flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.bg }}>
      {parts.filter((p) => p.value > 0).map((p, i) => (
        <View key={i} style={{ width: `${(p.value / total) * 100}%`, backgroundColor: p.color }} />
      ))}
    </View>
  );
}
