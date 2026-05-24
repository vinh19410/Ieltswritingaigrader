import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/ui/tabs";
import { EssaySubmission } from "./components/EssaySubmission";
import { GradingResults } from "./components/GradingResults";
import { ErrorTracking } from "./components/ErrorTracking";
import { DrillExercises } from "./components/DrillExercises";
import { SubscriptionPlans } from "./components/SubscriptionPlans";
import { generateMockGrading } from "./components/mockData";
import { FileText, BarChart3, BookOpen, CreditCard, GraduationCap } from "lucide-react";

export default function App() {
  const [activeTab, setActiveTab] = useState("submit");
  const [gradingResult, setGradingResult] = useState<any>(null);

  const handleEssaySubmit = (essay: {
    task: string;
    type: string;
    content: string;
    question: string;
  }) => {
    const result = generateMockGrading(essay);
    setGradingResult(result);
    setActiveTab("results");
  };

  const handleNewEssay = () => {
    setGradingResult(null);
    setActiveTab("submit");
  };

  const handleViewDrills = () => {
    setActiveTab("drills");
  };

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="text-center space-y-2 pb-4">
          <div className="flex items-center justify-center gap-2">
            <GraduationCap className="w-8 h-8 text-primary" />
            <h1 className="text-3xl md:text-4xl font-bold">IELTS Writing AI Grader</h1>
          </div>
          <p className="text-muted-foreground">
            Get instant, detailed feedback on your IELTS essays with band scores and personalized improvement plans
          </p>
        </header>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full max-w-3xl mx-auto grid-cols-5">
            <TabsTrigger value="submit">
              <FileText className="w-4 h-4 mr-2" />
              Submit
            </TabsTrigger>
            <TabsTrigger value="results" disabled={!gradingResult}>
              <BarChart3 className="w-4 h-4 mr-2" />
              Results
            </TabsTrigger>
            <TabsTrigger value="tracking">
              <BarChart3 className="w-4 h-4 mr-2" />
              Progress
            </TabsTrigger>
            <TabsTrigger value="drills">
              <BookOpen className="w-4 h-4 mr-2" />
              Drills
            </TabsTrigger>
            <TabsTrigger value="plans">
              <CreditCard className="w-4 h-4 mr-2" />
              Plans
            </TabsTrigger>
          </TabsList>

          <TabsContent value="submit" className="mt-6">
            <EssaySubmission onSubmit={handleEssaySubmit} />
          </TabsContent>

          <TabsContent value="results" className="mt-6">
            {gradingResult ? (
              <GradingResults
                result={gradingResult}
                onNewEssay={handleNewEssay}
                onViewDrills={handleViewDrills}
              />
            ) : (
              <div className="text-center py-12 text-muted-foreground">
                Submit an essay to see results
              </div>
            )}
          </TabsContent>

          <TabsContent value="tracking" className="mt-6">
            <ErrorTracking />
          </TabsContent>

          <TabsContent value="drills" className="mt-6">
            <DrillExercises />
          </TabsContent>

          <TabsContent value="plans" className="mt-6">
            <SubscriptionPlans />
          </TabsContent>
        </Tabs>

        <footer className="text-center text-sm text-muted-foreground pt-8 border-t">
          <p>
            AI-powered IELTS Writing assessment | Band scores calibrated to official IELTS criteria
          </p>
        </footer>
      </div>
    </div>
  );
}