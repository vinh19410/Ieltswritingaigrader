import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { updateUserSettings } from "../api-client";
import { userSettingsQueryOptions } from "../server-state-query-options";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Loader2 } from "lucide-react";

const BAND_OPTIONS = [
  { value: "null", label: "Not set" },
  { value: "4", label: "4.0" },
  { value: "4.5", label: "4.5" },
  { value: "5", label: "5.0" },
  { value: "5.5", label: "5.5" },
  { value: "6", label: "6.0" },
  { value: "6.5", label: "6.5" },
  { value: "7", label: "7.0" },
  { value: "7.5", label: "7.5" },
  { value: "8", label: "8.0" },
  { value: "8.5", label: "8.5" },
  { value: "9", label: "9.0" },
];

export function UserSettingsForm() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery(userSettingsQueryOptions());

  const mutation = useMutation({
    mutationFn: updateUserSettings,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-settings'] });
      queryClient.invalidateQueries({ queryKey: ['tracking', 'progress'] });
      toast.success("Settings saved");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    },
  });

  const handleTargetChange = (value: string) => {
    const targetBand = value === "null" ? null : parseFloat(value);
    mutation.mutate({ targetBand });
  };

  const handleCurrentChange = (value: string) => {
    const currentBand = value === "null" ? null : parseFloat(value);
    mutation.mutate({ currentBand });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const targetValue = data?.targetBand != null ? String(data.targetBand) : "null";
  const currentValue = data?.currentBand != null ? String(data.currentBand) : "null";

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Current Band Score</CardTitle>
          <CardDescription>Your current IELTS Writing band score.</CardDescription>
        </CardHeader>
        <CardContent>
          <Select value={currentValue} onValueChange={handleCurrentChange} disabled={mutation.isPending}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="Select current band" />
            </SelectTrigger>
            <SelectContent>
              {BAND_OPTIONS.map(opt => (
                <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Target Band Score</CardTitle>
          <CardDescription>Set your target IELTS band score to track progress towards your goal.</CardDescription>
        </CardHeader>
        <CardContent>
          <Select value={targetValue} onValueChange={handleTargetChange} disabled={mutation.isPending}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="Select target band" />
            </SelectTrigger>
            <SelectContent>
              {BAND_OPTIONS.map(opt => (
                <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>
    </div>
  );
}
