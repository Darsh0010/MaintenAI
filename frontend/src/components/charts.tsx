import {
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  Cell,
  Legend,
} from "recharts";
export function LinePlot({
  data,
  x,
  lines,
  yDomain,
}: {
  data: any[];
  x: string;
  lines: { key: string; name?: string }[];
  yDomain?: [number, number];
}) {
  return (
    <div
      className="chart"
      role="img"
      aria-label={lines.map((l) => l.name || l.key).join(", ") + " chart"}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{ top: 10, right: 20, left: -15, bottom: 5 }}
        >
          <CartesianGrid
            stroke="var(--border)"
            strokeDasharray="3 5"
            vertical={false}
          />
          <XAxis dataKey={x} stroke="#888" fontSize={11} minTickGap={35} />
          <YAxis domain={yDomain} stroke="#888" fontSize={11} />
          <Tooltip
            contentStyle={{
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              color: "var(--text)",
            }}
          />
          <Legend />
          {lines.map((l, i) => (
            <Line
              key={l.key}
              dataKey={l.key}
              name={l.name || l.key}
              stroke={["#ddd", "#888", "#555"][i % 3]}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
export function Bars({
  data,
  x = "name",
  value = "value",
  signed = false,
}: {
  data: any[];
  x?: string;
  value?: string;
  signed?: boolean;
}) {
  return (
    <div className="chart" role="img" aria-label="Bar chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 10, right: 20, left: -10, bottom: 30 }}
        >
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey={x}
            stroke="#888"
            fontSize={10}
            angle={-15}
            textAnchor="end"
            interval={0}
          />
          <YAxis stroke="#888" fontSize={11} />
          <Tooltip
            contentStyle={{
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: 8,
            }}
          />
          <Bar dataKey={value} radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {data.map((d, i) => (
              <Cell
                key={i}
                fill={
                  signed
                    ? d[value] >= 0
                      ? "#ddd"
                      : "#666"
                    : ["#ddd", "#aaa", "#777", "#555"][i % 4]
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
