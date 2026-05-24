import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Progress } from "./ui/progress";
import { Badge } from "./ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, Legend } from "recharts";
import { TrendingDown, TrendingUp, Target, AlertTriangle } from "lucide-react";
import { Button } from "./ui/button";

interface ErrorStats {
  category: string;
  count: number;
  trend: "up" | "down" | "stable";
  lastEssays: number[];
}

export function ErrorTracking() {
  const errorStats: ErrorStats[] = [
    { category: "Subject-Verb Agreement", count: 12, trend: "down", lastEssays: [4, 3, 2, 3, 0] },
    { category: "Article Usage (a/an/the)", count: 18, trend: "stable", lastEssays: [4, 3, 4, 4, 3] },
    { category: "Cohesive Devices Overuse", count: 8, trend: "down", lastEssays: [3, 2, 2, 1, 0] },
    { category: "Comma Splices", count: 15, trend: "up", lastEssays: [2, 2, 3, 4, 4] },
    { category: "Word Choice/Collocation", count: 22, trend: "stable", lastEssays: [5, 4, 4, 5, 4] },
    { category: "Tense Consistency", count: 10, trend: "down", lastEssays: [3, 3, 2, 1, 1] },
  ];

  const pieData = errorStats.map(e => ({ name: e.category, value: e.count }));
  const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#8884D8", "#82CA9D"];

  const progressData = [
    { essay: "Essay 1", band: 5.5 },
    { essay: "Essay 2", band: 6.0 },
    { essay: "Essay 3", band: 6.0 },
    { essay: "Essay 4", band: 6.5 },
    { essay: "Essay 5", band: 7.0 },
  ];

  const criteriaProgress = [
    { name: "Task Response", essay1: 5.5, essay2: 6.0, essay3: 6.5, essay4: 7.0, essay5: 7.0 },
    { name: "Coherence", essay1: 6.0, essay2: 6.0, essay3: 6.5, essay4: 6.5, essay5: 7.5 },
    { name: "Lexical", essay1: 5.5, essay2: 5.5, essay3: 6.0, essay4: 6.5, essay5: 7.0 },
    { name: "Grammar", essay1: 5.0, essay2: 5.5, essay3: 6.0, essay4: 6.0, essay5: 6.5 },
  ];

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Error Tracking & Progress</h2>
          <p className="text-muted-foreground">Monitor your recurring mistakes and improvement over time</p>
        </div>
        <Badge variant="secondary" className="text-lg px-4 py-2">
          5 Essays Analyzed
        </Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Overall Progress</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <div className="text-3xl font-bold">7.0</div>
              <div className="flex items-center text-green-600 text-sm">
                <TrendingUp className="w-4 h-4 mr-1" />
                +1.5 from start
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Errors Fixed</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <div className="text-3xl font-bold">47</div>
              <div className="flex items-center text-green-600 text-sm">
                <TrendingDown className="w-4 h-4 mr-1" />
                -32% this month
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Target Band</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <div className="text-3xl font-bold">8.0</div>
              <div className="flex items-center text-blue-600 text-sm">
                <Target className="w-4 h-4 mr-1" />
                86% complete
              </div>
            </div>
            <Progress value={86} className="mt-2" />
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
                <CardDescription>Total errors by category (last 5 essays)</CardDescription>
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
                      {pieData.map((entry, index) => (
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
                  {errorStats.map((stat, idx) => (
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
                      <Progress value={(stat.count / 25) * 100} className="h-2" />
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
              <CardDescription>Your improvement trajectory over the last 5 essays</CardDescription>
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
                <BarChart data={criteriaProgress}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis domain={[4, 9]} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="essay1" fill="#8884d8" name="Essay 1" />
                  <Bar dataKey="essay2" fill="#82ca9d" name="Essay 2" />
                  <Bar dataKey="essay3" fill="#ffc658" name="Essay 3" />
                  <Bar dataKey="essay4" fill="#ff7c7c" name="Essay 4" />
                  <Bar dataKey="essay5" fill="#a28bf4" name="Essay 5" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Card className="bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800">
        <CardHeader>
          <CardTitle className="text-blue-900 dark:text-blue-100">Next Steps</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-orange-600 mt-0.5 flex-shrink-0" />
            <div>
              <div className="font-medium text-blue-900 dark:text-blue-100">Focus on Comma Splices</div>
              <div className="text-sm text-blue-700 dark:text-blue-300">
                This error is trending up. Complete the targeted drill exercises to improve.
              </div>
              <Button variant="link" className="px-0 h-auto text-blue-600 dark:text-blue-400">
                Start Drill →
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
