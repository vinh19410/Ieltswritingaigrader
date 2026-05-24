import { useNavigate } from "@tanstack/react-router";
import { Button } from "./components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./components/ui/card";

export function NotFoundSection() {
  const navigate = useNavigate();

  return (
    <Card className="mx-auto w-full max-w-xl">
      <CardHeader>
        <CardTitle>Page not found</CardTitle>
        <CardDescription>Return to the question list to continue.</CardDescription>
      </CardHeader>
      <CardContent>
        <Button type="button" onClick={() => void navigate({ to: "/questions" })}>
          Go to questions
        </Button>
      </CardContent>
    </Card>
  );
}
