import { ProfileForm } from "@/modules/profile/components/profile-form";
import { AdminEmailSettings } from "@/modules/profile/components/AdminEmailSettings";
import { ProtectedRoute } from "@/components/protected-route";

export default function ProfilePage() {
  return (
    <ProtectedRoute>
      <div>
        <ProfileForm />
        <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 16px" }}>
          <AdminEmailSettings />
        </div>
      </div>
    </ProtectedRoute>
  );
}
