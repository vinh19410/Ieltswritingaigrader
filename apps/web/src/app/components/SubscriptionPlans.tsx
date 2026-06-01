import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { Check, Users, GraduationCap, Building, Sparkles } from "lucide-react";

export function SubscriptionPlans() {
  const b2cPlans = [
    {
      name: "Basic",
      price: "$9.99",
      period: "month",
      description: "Perfect for beginners",
      features: [
        "5 essays graded per month",
        "Basic error tracking",
        "Access to practice exercises",
        "Band score breakdown",
        "Email support"
      ],
      popular: false
    },
    {
      name: "Pro",
      price: "$19.99",
      period: "month",
      description: "For serious IELTS candidates",
      features: [
        "20 essays graded per month",
        "Advanced error analytics",
        "Unlimited practice exercises",
        "Progress tracking & trends",
        "Personalized study plan",
        "Priority email support",
        "Export detailed reports"
      ],
      popular: true
    },
    {
      name: "Unlimited",
      price: "$39.99",
      period: "month",
      description: "Maximum preparation power",
      features: [
        "Unlimited essay grading",
        "AI-powered study recommendations",
        "Custom exercise creation",
        "Historical essay comparison",
        "Advanced analytics dashboard",
        "1-on-1 tutor consultation (monthly)",
        "Priority support with chat",
        "API access"
      ],
      popular: false
    }
  ];

  const b2bPlans = [
    {
      name: "Teacher",
      price: "$49.99",
      period: "month",
      description: "For individual educators",
      features: [
        "Up to 50 students",
        "100 essay gradings/month",
        "Student progress dashboard",
        "Edit & override AI feedback",
        "Export branded reports",
        "Bulk essay upload",
        "Student management tools"
      ],
      icon: GraduationCap
    },
    {
      name: "School",
      price: "$199.99",
      period: "month",
      description: "For language centers & schools",
      features: [
        "Up to 200 students",
        "500 essay gradings/month",
        "Multi-teacher accounts",
        "Class/cohort management",
        "White-label reports",
        "Custom rubric templates",
        "Analytics & insights",
        "Priority support",
        "Onboarding training"
      ],
      icon: Building
    },
    {
      name: "Enterprise",
      price: "Custom",
      period: "pricing",
      description: "For large organizations",
      features: [
        "Unlimited students & teachers",
        "Unlimited essay grading",
        "SSO & LMS integration",
        "Custom AI training",
        "Dedicated account manager",
        "SLA & uptime guarantee",
        "Custom integrations",
        "On-premise deployment option",
        "Advanced security & compliance"
      ],
      icon: Users
    }
  ];

  return (
    <div className="w-full max-w-7xl mx-auto space-y-8">
      <div className="text-center space-y-2">
        <h2 className="text-3xl font-bold">Choose Your Plan</h2>
        <p className="text-muted-foreground">
          Whether you're a student or an educator, we have a plan for you
        </p>
      </div>

      <Tabs defaultValue="b2c" className="w-full">
        <TabsList className="grid w-full max-w-md mx-auto grid-cols-2">
          <TabsTrigger value="b2c">
            <GraduationCap className="w-4 h-4 mr-2" />
            Students (B2C)
          </TabsTrigger>
          <TabsTrigger value="b2b">
            <Users className="w-4 h-4 mr-2" />
            Teachers (B2B)
          </TabsTrigger>
        </TabsList>

        <TabsContent value="b2c" className="mt-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {b2cPlans.map((plan, idx) => (
              <Card
                key={idx}
                className={`relative ${plan.popular ? "border-2 border-primary shadow-lg" : ""}`}
              >
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge className="bg-primary">
                      <Sparkles className="w-3 h-3 mr-1" />
                      Most Popular
                    </Badge>
                  </div>
                )}
                <CardHeader>
                  <CardTitle>{plan.name}</CardTitle>
                  <CardDescription>{plan.description}</CardDescription>
                  <div className="pt-4">
                    <div className="flex items-baseline gap-1">
                      <span className="text-4xl font-bold">{plan.price}</span>
                      <span className="text-muted-foreground">/ {plan.period}</span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ul className="space-y-2">
                    {plan.features.map((feature, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Check className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
                        <span className="text-sm">{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <Button
                    className="w-full"
                    variant={plan.popular ? "default" : "outline"}
                  >
                    Get Started
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="mt-8 text-center">
            <p className="text-sm text-muted-foreground">
              All plans include a 7-day free trial. Cancel anytime.
            </p>
          </div>
        </TabsContent>

        <TabsContent value="b2b" className="mt-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {b2bPlans.map((plan, idx) => {
              const Icon = plan.icon;
              return (
                <Card key={idx} className="relative">
                  <CardHeader>
                    <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                      <Icon className="w-6 h-6 text-primary" />
                    </div>
                    <CardTitle>{plan.name}</CardTitle>
                    <CardDescription>{plan.description}</CardDescription>
                    <div className="pt-4">
                      <div className="flex items-baseline gap-1">
                        <span className="text-4xl font-bold">{plan.price}</span>
                        {plan.price !== "Custom" && (
                          <span className="text-muted-foreground">/ {plan.period}</span>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <ul className="space-y-2">
                      {plan.features.map((feature, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Check className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
                          <span className="text-sm">{feature}</span>
                        </li>
                      ))}
                    </ul>
                    <Button className="w-full">
                      {plan.price === "Custom" ? "Contact Sales" : "Get Started"}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <Card className="mt-8 bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-950 dark:to-purple-950 border-blue-200">
            <CardHeader>
              <CardTitle>Why Teachers Love Our Platform</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="space-y-2">
                  <div className="text-3xl font-bold text-blue-600">80%</div>
                  <div className="text-sm text-muted-foreground">
                    Average time saved on grading
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="text-3xl font-bold text-purple-600">95%</div>
                  <div className="text-sm text-muted-foreground">
                    Teacher satisfaction rate
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="text-3xl font-bold text-green-600">+1.2</div>
                  <div className="text-sm text-muted-foreground">
                    Average band score improvement
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
