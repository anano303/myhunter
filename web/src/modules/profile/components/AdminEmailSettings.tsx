"use client";

import { useEffect, useState } from "react";
import { Mail, Pencil } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { Role } from "@/types/role";
import { useToast } from "@/hooks/use-toast";
import { apiClient } from "@/lib/api-client";
// Same card styles as the pickup address editor.
import "./PickupAddressEditor.css";

interface AdminEmailResponse {
  email: string | null;
  fallback: string;
}

/** Admin-only: where order / contact / out-of-stock notifications are sent. */
export function AdminEmailSettings() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === Role.Admin;
  const [data, setData] = useState<AdminEmailResponse | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (!isAdmin) return;
    apiClient
      .get<AdminEmailResponse>("/site-content/settings/admin-email")
      .then(({ data }) => setData(data))
      .catch((error) => console.error("Failed to load admin email:", error));
  }, [isAdmin]);

  if (!isAdmin) return null;

  const current = data?.email || data?.fallback || "";

  const save = async () => {
    setIsSaving(true);
    try {
      const { data: saved } = await apiClient.put<AdminEmailResponse>(
        "/site-content/settings/admin-email",
        { email: draft.trim() },
      );
      setData(saved);
      setIsEditing(false);
      toast({
        title: "შენახულია",
        description: "შეტყობინებები ახალ მისამართზე მოვა (1 წუთში)",
      });
    } catch (error) {
      console.error("Failed to save admin email:", error);
      toast({
        title: "შეცდომა",
        description: "ელფოსტა არასწორია ან შენახვა ვერ მოხერხდა",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="pickup-address-editor">
      <div className="pickup-address-editor-header">
        <h2>
          <Mail size={18} /> შეტყობინებების ელფოსტა
          <span className="pickup-address-editor-badge">ადმინი</span>
        </h2>
        {!isEditing && (
          <button
            type="button"
            className="pickup-address-editor-edit"
            onClick={() => {
              setDraft(data?.email || data?.fallback || "");
              setIsEditing(true);
            }}
            disabled={!data}
            title="რედაქტირება"
            aria-label="ადმინის ელფოსტის რედაქტირება"
          >
            <Pencil size={16} />
          </button>
        )}
      </div>

      {isEditing ? (
        <div className="pickup-address-editor-form">
          <label>
            <span>ელფოსტა (რამდენიმე - მძიმით გამოყოფილი)</span>
            <input
              type="text"
              inputMode="email"
              value={draft}
              maxLength={600}
              placeholder={data?.fallback}
              onChange={(event) => setDraft(event.target.value)}
            />
          </label>
          <div className="pickup-address-editor-actions">
            <button
              type="button"
              className="cancel"
              onClick={() => setIsEditing(false)}
              disabled={isSaving}
            >
              გაუქმება
            </button>
            <button
              type="button"
              className="save"
              onClick={save}
              disabled={isSaving}
            >
              {isSaving ? "ინახება..." : "შენახვა"}
            </button>
          </div>
        </div>
      ) : (
        <div className="pickup-address-editor-view">
          <p>
            <strong>მეილები მოდის:</strong> {current || "..."}
          </p>
          <p className="pickup-address-editor-note">
            ამ მისამართზე მოდის ახალი შეკვეთების, საკონტაქტო ფორმის და მარაგის
            ამოწურვის შეტყობინებები.
          </p>
        </div>
      )}
    </div>
  );
}
