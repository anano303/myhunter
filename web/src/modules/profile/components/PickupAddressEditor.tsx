"use client";

import { useState } from "react";
import { Pencil, MapPin } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { Role } from "@/types/role";
import { useToast } from "@/hooks/use-toast";
import {
  savePickupAddress,
  usePickupAddress,
  type PickupAddress,
} from "@/lib/pickup-address";
import "./PickupAddressEditor.css";

/** Admin-only card for the store pickup address shown at checkout. */
export function PickupAddressEditor() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { pickup, setPickup, loaded } = usePickupAddress();
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState<PickupAddress>(pickup);

  if (user?.role !== Role.Admin) return null;

  const startEditing = () => {
    setForm(pickup);
    setIsEditing(true);
  };

  const save = async () => {
    if (!form.address.trim()) {
      toast({
        title: "შეცდომა",
        description: "მისამართი სავალდებულოა",
        variant: "destructive",
      });
      return;
    }
    setIsSaving(true);
    try {
      const saved = await savePickupAddress({
        address: form.address.trim(),
        hours: form.hours.trim(),
        phone: form.phone.trim(),
      });
      setPickup(saved);
      setIsEditing(false);
      toast({ title: "შენახულია", description: "გატანის მისამართი განახლდა" });
    } catch (error) {
      console.error("Failed to save pickup address:", error);
      toast({
        title: "შეცდომა",
        description: "შენახვა ვერ მოხერხდა",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const fields: Array<[keyof PickupAddress, string]> = [
    ["address", "მისამართი *"],
    ["hours", "სამუშაო საათები"],
    ["phone", "ტელეფონი"],
  ];

  return (
    <div className="pickup-address-editor">
      <div className="pickup-address-editor-header">
        <h2>
          <MapPin size={18} /> თვითგატანის მისამართი
          <span className="pickup-address-editor-badge">ადმინი</span>
        </h2>
        {!isEditing && (
          <button
            type="button"
            className="pickup-address-editor-edit"
            onClick={startEditing}
            disabled={!loaded}
            title="რედაქტირება"
            aria-label="გატანის მისამართის რედაქტირება"
          >
            <Pencil size={16} />
          </button>
        )}
      </div>

      {isEditing ? (
        <div className="pickup-address-editor-form">
          {fields.map(([field, label]) => (
            <label key={field}>
              <span>{label}</span>
              <input
                type="text"
                value={form[field]}
                maxLength={300}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, [field]: event.target.value }))
                }
              />
            </label>
          ))}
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
            <strong>მისამართი:</strong> {pickup.address}
          </p>
          {pickup.hours && (
            <p>
              <strong>სამუშაო საათები:</strong> {pickup.hours}
            </p>
          )}
          {pickup.phone && (
            <p>
              <strong>ტელეფონი:</strong> {pickup.phone}
            </p>
          )}
          <p className="pickup-address-editor-note">
            ეს მისამართი ჩანს checkout-ზე, როცა მომხმარებელი თვითგატანას
            ირჩევს.
          </p>
        </div>
      )}
    </div>
  );
}
