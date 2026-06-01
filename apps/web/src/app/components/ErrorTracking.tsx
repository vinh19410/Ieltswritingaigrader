import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Progress } from "./ui/progress";
import { Badge } from "./ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, Legend } from "recharts";
import { TrendingDown, TrendingUp, Target, AlertTriangle, Loader2 } from "lucide-react";
import { trackingProgressQueryOptions } from "../server-state-query-options";

const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#8884D8", "#82CA9D"];

export function ErrorTracking() {
  const { data, isLoading, error } = useQuery(trackingProgressQueryOptions());

  if (isLoading) {
    return (
      <div className="w-full max-w-6xl mx-auto flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="w-full max-w-6xl mx-auto flex items-center justify-center py-20">
        <p className="text-destructive">Failed to load tracking data. Please try again later.</p>
      </div>
    );
  }

  if (data.totalSubmissions === 0) {
    return (
      <div className="w-full max-w-6xl mx-auto flex flex-col items-center justify-center py-20 space-y-4">
        <Target className="w-16 h-16 text-muted-foreground" />
        <h3 className="text-xl font-semibold">No submissions yet</h3>
        <p className="text-muted-foreground text-center max-w-md">
          Start practicing to see your progress. Submit your first essay to begin tracking your improvement.
        </p>
      </div>
    );
  }

  const pieData = data.errorBreakdown.map(e => ({ name: e.category, value: e.count }));

  const progressData = data.bandHistory.map(h => ({
    essay: new Date(h.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    band: h.band,
  }));

  const criteriaChartData = data.criteriaProgress.map(c => {
    const row: Record<string, string | number> = { name: c.name };
    c.submissions.forEach((s, i) => { row[`essay${i + 1}`] = s.band; });
    return row;
  });

  const maxSubmissions = Math.max(...data.criteriaProgress.map(c => c.submissions.length), 0);
  const barColors = ["#8884d8", "#82ca9d", "#ffc658", "#ff7c7c", "#a28bf4"];

  const topError = data.errorBreakdown[0];
  const maxErrorCount = data.errorBreakdown.length > 0
    ? Math.max(...data.errorBreakdown.map(e => e.count))
    : 1;

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Error Tracking & Progress</h2>
          <p className="text-muted-foreground">Monitor your recurring mistakes and improvement over time</p>
        </div>
        <Badge variant="secondary" className="text-lg px-4 py-2">
          {data.totalSubmissions} Essays Analyzed
        </Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Overall Progress</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <div className="text-3xl font-bold">{data.overallBand ?? '—'}</div>
              {data.bandImprovement !== 0 && (
                <div className={`flex items-center text-sm ${data.bandImprovement > 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {data.bandImprovement > 0 ? <TrendingUp className="w-4 h-4 mr-1" /> : <TrendingDown className="w-4 h-4 mr-1" />}
                  {data.bandImprovement > 0 ? '+' : ''}{data.bandImprovement.toFixed(1)} from start
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Errors Fixed</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <div className="text-3xl font-bold">{data.totalErrors}</div>
              {data.errorReduction !== 0 && (
                <div className={`flex items-center text-sm ${data.errorReduction > 0 ? 'text-green-600' : 'text-red-600'}`}>
                  <TrendingDown className="w-4 h-4 mr-1" />
                  {data.errorReduction > 0
                    ? `-${Math.round(data.errorReduction)}% reduction`
                    : `increased by ${Math.abs(Math.round(data.errorReduction))}%`}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Target Band</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <div className="text-3xl font-bold">{data.targetBand ?? '—'}</div>
              {data.targetBand && (
                <div className="flex items-center text-blue-600 text-sm">
                  <Target className="w-4 h-4 mr-1" />
                  {Math.round(data.targetProgress)}% complete
                </div>
              )}
            </div>
            {data.targetBand && <Progress value={data.targetProgress} className="mt-2" />}
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="errors" className="w-full">
        <TabsList>
          <TabsTrigger value="errors">Error Breakdown</TabsTrigger>
          <TabsTrigger value="progress">Band Progress</TabsTrigger>
          <TabsTrigger value="criteria">By Criteria</TabsTrigger>
        </TabsList>

        <TabsContent value="errors" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Error Distribution</CardTitle>
                <CardDescription>Total errors by category</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={(entry) => entry.name}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {pieData.map((_entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Error Categories</CardTitle>
                <CardDescription>Frequency and trends</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {data.errorBreakdown.map((stat, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium">{stat.category}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-muted-foreground">{stat.count} errors</span>
                          {stat.trend === "down" && (
                            <TrendingDown className="w-4 h-4 text-green-600" />
                          )}
                          {stat.trend === "up" && (
                            <TrendingUp className="w-4 h-4 text-red-600" />
                          )}
                          {stat.trend === "stable" && (
                            <AlertTriangle className="w-4 h-4 text-yellow-600" />
                          )}
                        </div>
                      </div>
                      <Progress value={(stat.count / maxErrorCount) * 100} className="h-2" />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="progress">
          <Card>
            <CardHeader>
              <CardTitle>Overall Band Score Progress</CardTitle>
              <CardDescription>Your improvement trajectory</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={350}>
                <LineChart data={progressData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="essay" />
                  <YAxis domain={[4, 9]} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="band" stroke="#8884d8" strokeWidth={2} name="Band Score" />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="criteria">
          <Card>
            <CardHeader>
              <CardTitle>Progress by Assessment Criteria</CardTitle>
              <CardDescription>Track improvement across all 4 IELTS criteria</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={350}>
                <BarChart data={criteriaChartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis domain={[4, 9]} />
                  <Tooltip />
                  <Legend />
                  {Array.from({ length: maxSubmissions }, (_, i) => (
                    <Bar key={i} dataKey={`essay${i + 1}`} fill={barColors[i % barColors.length]} name={`Essay ${i + 1}`} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {topError && (
        <Card className="bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800">
          <CardHeader>
            <CardTitle className="text-blue-900 dark:text-blue-100">Next Steps</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-orange-600 mt-0.5 flex-shrink-0" />
              <div>
                <div className="font-medium text-blue-900 dark:text-blue-100">Focus on {topError.category}</div>
                <div className="text-sm text-blue-700 dark:text-blue-300">
                  {topError.trend === 'up'
                    ? 'This error is trending up. Review your past submissions to improve.'
                    : topError.trend === 'down'
                      ? 'Good progress! Keep working on reducing this error further.'
                      : 'This is your most common error. Focus on it in your next essay.'}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
