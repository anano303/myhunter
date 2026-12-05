"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import logo from "../../assets/Images/logo.png";
import { Pencil } from "lucide-react";
import { useLanguage } from "@/hooks/LanguageContext";
import { useAuth } from "@/hooks/use-auth";
import { Role } from "@/types/role";
import { getSiteContent, updateSiteContent } from "@/lib/site-content";
import { SimpleMarkup } from "./simple-markup";
import {
  DEFAULT_INSTALLMENT_TERMS,
  INSTALLMENT_TERMS_KEYS,
  type InstallmentBank,
} from "./installment-terms-defaults";
import "./footer.css";

export default function Footer() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const isAdmin = user?.role === Role.Admin;
  const [isInstallmentModalOpen, setIsInstallmentModalOpen] =
    React.useState(false);
  const [selectedBank, setSelectedBank] =
    React.useState<InstallmentBank>("bog");
  // Saved terms from the database; null = not saved yet (use the default).
  const [savedTerms, setSavedTerms] = React.useState<
    Record<InstallmentBank, string | null>
  >({ bog: null, credo: null });
  const [termsLoaded, setTermsLoaded] = React.useState(false);
  const [isEditing, setIsEditing] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const [isSaving, setIsSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  const termsText =
    savedTerms[selectedBank] ?? DEFAULT_INSTALLMENT_TERMS[selectedBank];

  React.useEffect(() => {
    if (!isInstallmentModalOpen || termsLoaded) return;
    let cancelled = false;
    (async () => {
      const banks: InstallmentBank[] = ["bog", "credo"];
      const results = await Promise.allSettled(
        banks.map((bank) => getSiteContent(INSTALLMENT_TERMS_KEYS[bank])),
      );
      if (cancelled) return;
      const next: Record<InstallmentBank, string | null> = {
        bog: null,
        credo: null,
      };
      results.forEach((result, index) => {
        if (result.status === "fulfilled") {
          next[banks[index]] = result.value.content;
        }
      });
      setSavedTerms(next);
      setTermsLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [isInstallmentModalOpen, termsLoaded]);

  const closeInstallmentModal = () => {
    setIsInstallmentModalOpen(false);
    setIsEditing(false);
    setSaveError(null);
  };

  const startEditing = () => {
    setDraft(termsText);
    setSaveError(null);
    setIsEditing(true);
  };

  const saveTerms = async () => {
    setIsSaving(true);
    setSaveError(null);
    try {
      const result = await updateSiteContent(
        INSTALLMENT_TERMS_KEYS[selectedBank],
        draft,
      );
      setSavedTerms((prev) => ({ ...prev, [selectedBank]: result.content }));
      setIsEditing(false);
    } catch (error) {
      console.error("Failed to save installment terms:", error);
      setSaveError("შენახვა ვერ მოხერხდა. სცადეთ თავიდან.");
    } finally {
      setIsSaving(false);
    }
  };

  React.useEffect(() => {
    if (!isInstallmentModalOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsInstallmentModalOpen(false);
        setIsEditing(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isInstallmentModalOpen]);

  return (
    <footer className="site-footer">
      <div className="footer-wrapper">
        <div className="footer-content">
          <div className="footer-navigation">
            <div className="footer-links">
              <Link href="/" className="footer-link">
                {t("navigation.homePage")}
              </Link>
              <Link href="/shop" className="footer-link">
                {t("navigation.shop")}
              </Link>
              <Link href="/about" className="footer-link">
                {t("navigation.about")}
              </Link>
              <Link href="/contact" className="footer-link">
                {t("navigation.contact")}
              </Link>
              <Link
                href="/privacy-policy"
                className="footer-link footer-policy-link"
              >
                {t("footer.privacy")}
              </Link>
              <Link
                href="/terms-and-conditions"
                className="footer-link footer-policy-link"
              >
                {t("footer.terms")}
              </Link>
              <Link
                href="/return-policy"
                className="footer-link footer-policy-link"
              >
                {t("footer.returnPolicy")}
              </Link>
            </div>
          </div>
          <div className="footer-logo">
            <Image
              src={logo}
              alt="MyHunter Logo"
              width={160}
              height={95}
              className="footer-logo-image"
            />
          </div>
          <div className="footer-info">
            <div className="contact-info">
              <address className="footer-contact">
                <div className="top-contacts">
                  <p>{t("footer.address")}</p>
                  <p>{t("footer.email")}</p>
                </div>
                <p className="bottom-contact">{t("footer.phone")}</p>
              </address>
            </div>
          </div>
        </div>
        <button
          type="button"
          className="footer-installment"
          onClick={() => setIsInstallmentModalOpen(true)}
        >
          <span className="footer-installment-brand">
            <img
              src="/dayavi.webp"
              alt="Credo განვადება"
              className="footer-installment-logo"
            />
            <img
              src="/bog-logo-white.svg"
              alt="საქართველოს ბანკი"
              className="footer-installment-logo"
            />
            <span>განვადების პირობები</span>
          </span>
        </button>
        <div className="footer-bottom">
          <p className="copyright">
            Created by{" "}
            <a
              href="https://bestsoft.ge"
              target="_blank"
              rel="noopener noreferrer"
              className="bestsoft-link"
            >
              BESTSOFT.GE
            </a>
          </p>
        </div>
      </div>

      {isInstallmentModalOpen && (
        <div
          className="installment-modal-backdrop"
          onClick={closeInstallmentModal}
        >
          <div
            className="installment-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="installment-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="installment-modal-close"
              aria-label="Close installment terms"
              onClick={closeInstallmentModal}
            >
              ×
            </button>

            <div className="installment-modal-header">
              <h2 id="installment-modal-title">განვადების პირობები</h2>
            </div>

            <p>აირჩიეთ ბანკი, რომლის პირობების ნახვაც გსურთ:</p>

            <div
              className="installment-bank-tabs"
              role="tablist"
              aria-label="განვადების ბანკი"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedBank === "bog"}
                className={`installment-bank-tab bog${
                  selectedBank === "bog" ? " active" : ""
                }`}
                onClick={() => {
                  setSelectedBank("bog");
                  setIsEditing(false);
                }}
              >
                <img
                  src="/bog-logo.svg"
                  alt=""
                  className="installment-bank-tab-logo"
                />
                <span>საქართველოს ბანკი</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={selectedBank === "credo"}
                className={`installment-bank-tab credo${
                  selectedBank === "credo" ? " active" : ""
                }`}
                onClick={() => {
                  setSelectedBank("credo");
                  setIsEditing(false);
                }}
              >
                <img
                  src="/dayavi.webp"
                  alt=""
                  className="installment-bank-tab-logo"
                />
                <span>კრედო ბანკი</span>
              </button>
            </div>

            <div role="tabpanel" className="installment-terms-panel">
              {isAdmin && !isEditing && (
                <button
                  type="button"
                  className="installment-terms-edit"
                  onClick={startEditing}
                  title="პირობების რედაქტირება"
                  aria-label="პირობების რედაქტირება"
                >
                  <Pencil size={16} />
                </button>
              )}

              {isEditing ? (
                <div className="installment-terms-editor">
                  <p className="installment-terms-editor-help">
                    ფორმატი: <code>&gt; ტექსტი</code> - გამოყოფილი ზოლი,{" "}
                    <code>## ტექსტი</code> - სათაური, <code>- ტექსტი</code> -
                    სიის პუნქტი, <code>**ტექსტი**</code> - მუქი,{" "}
                    <code>[ბმული](https://...)</code> - ბმული.
                  </p>
                  <textarea
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    rows={18}
                    maxLength={20000}
                    aria-label="განვადების პირობების ტექსტი"
                  />
                  {saveError && (
                    <p className="installment-terms-editor-error">
                      {saveError}
                    </p>
                  )}
                  <div className="installment-terms-editor-actions">
                    <button
                      type="button"
                      className="installment-terms-editor-cancel"
                      onClick={() => setIsEditing(false)}
                      disabled={isSaving}
                    >
                      გაუქმება
                    </button>
                    <button
                      type="button"
                      className="installment-terms-editor-save"
                      onClick={saveTerms}
                      disabled={isSaving}
                    >
                      {isSaving ? "ინახება..." : "შენახვა"}
                    </button>
                  </div>
                </div>
              ) : (
                <SimpleMarkup
                  text={termsText}
                  highlightClassName={
                    selectedBank === "bog"
                      ? "installment-highlight installment-highlight-bog"
                      : "installment-highlight"
                  }
                />
              )}
            </div>
          </div>
        </div>
      )}
    </footer>
  );
}
