import { useState } from "react";
import { Tabs, TabsContent } from "./components/ui/tabs";
import { EssaySubmission } from "./components/EssaySubmission";
import { QuestionSelection } from "./components/question-selection";
import { GradingResults } from "./components/GradingResults";
import { ErrorTracking } from "./components/ErrorTracking";
import { DrillExercises } from "./components/DrillExercises";
import { SubscriptionPlans } from "./components/SubscriptionPlans";
import { generateMockGrading } from "./components/mockData";
import type { WritingQuestion } from "./components/writing-questions";
import { GraduationCap } from "lucide-react";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "./components/ui/sidebar";
import {
  AppSidebarMenu,
  type AppSection,
  type GradingResult,
} from "./components/app-sidebar-menu";

export default function App() {
  const [activeTab, setActiveTab] = useState<AppSection>("questions");
  const [selectedQuestion, setSelectedQuestion] = useState<WritingQuestion | null>(null);
  const [gradingResult, setGradingResult] = useState<GradingResult | null>(null);

  const handleQuestionSelect = (question: WritingQuestion) => {
    setSelectedQuestion(question);
    setGradingResult(null);
    setActiveTab("submit");
  };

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
    setSelectedQuestion(null);
    setActiveTab("questions");
  };

  const handleViewDrills = () => {
    setActiveTab("drills");
  };

  return (
    <SidebarProvider>
      <AppSidebarMenu
        activeTab={activeTab}
        gradingResult={gradingResult}
        selectedQuestion={selectedQuestion}
        onNavigate={setActiveTab}
      />

      <SidebarInset className="min-w-0 overflow-x-hidden">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur md:hidden">
          <SidebarTrigger className="size-9" />
          <div className="min-w-0">
            <p className="truncate font-semibold">IELTS Writing AI Grader</p>
            <p className="truncate text-xs text-muted-foreground">Essay workspace</p>
          </div>
        </header>

        <div className="mx-auto flex min-w-0 w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-5 md:px-8 md:py-8">
          <header className="hidden border-b pb-5 md:block">
            <div className="flex items-start justify-between gap-6">
              <div className="max-w-3xl space-y-2">
                <div className="inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-1 text-sm text-muted-foreground">
                  <GraduationCap className="size-4 text-primary" />
                  IELTS Writing AI Grader
                </div>
                <h1 className="text-3xl font-bold md:text-4xl">Essay feedback workspace</h1>
                <p className="text-muted-foreground">
                  Get instant, detailed feedback on your IELTS essays with band scores and personalized improvement plans.
                </p>
              </div>
              <SidebarTrigger className="mt-1 size-9" />
            </div>
          </header>

          <Tabs value={activeTab} className="min-w-0 w-full">
            <TabsContent value="questions">
              <QuestionSelection onSelectQuestion={handleQuestionSelect} />
            </TabsContent>

            <TabsContent value="submit">
              <EssaySubmission
                selectedQuestion={selectedQuestion}
                onChooseDifferentQuestion={() => setActiveTab("questions")}
                onSubmit={handleEssaySubmit}
              />
            </TabsContent>

            <TabsContent value="results">
              {gradingResult ? (
                <GradingResults
                  result={gradingResult}
                  onNewEssay={handleNewEssay}
                  onViewDrills={handleViewDrills}
                />
              ) : (
                <div className="py-12 text-center text-muted-foreground">
                  Submit an essay to see results
                </div>
              )}
            </TabsContent>

            <TabsContent value="tracking">
              <ErrorTracking />
            </TabsContent>

            <TabsContent value="drills">
              <DrillExercises />
            </TabsContent>

            <TabsContent value="plans">
              <SubscriptionPlans />
            </TabsContent>
          </Tabs>

          <footer className="border-t pt-6 text-center text-sm text-muted-foreground">
            <p>
              AI-powered IELTS Writing assessment | Band scores calibrated to official IELTS criteria
            </p>
          </footer>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
