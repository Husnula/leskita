import { redirect } from "next/navigation";

// Halaman lama "Jadwal Rutin" sekarang jadi tab di /dashboard/schedule.
export default function ScheduleRulesRedirect() {
  redirect("/dashboard/schedule?tab=tetap");
}
