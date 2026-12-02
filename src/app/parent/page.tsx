import { redirect } from "next/navigation";

// Alamat lama portal orang tua dipertahankan agar tautan yang sudah beredar tetap jalan.
export default function ParentRedirect() {
  redirect("/ortu");
}
