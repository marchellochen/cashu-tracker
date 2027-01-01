import { lazy, Suspense, useState, type FormEvent } from "react";

import {
  MAX_CHARGES, MAX_ITEMS, MAX_PEOPLE, buildInput, newCharge, newItem, newPerson,
  type Draft, type DraftCharge, type DraftItem,
} from "../billDraft";
import { personColor } from "../personColors";
import type { ChargeSplitMode } from "../types";
import UiIcon from "./UiIcon";
import "../billReceipt.css";

const BillReceiptDialog = lazy(() => import("./BillReceiptDialog"));

interface BillBuilderProps {
  draft: Draft;
  onChange: (draft: Draft) => void;
  onSubmit: () => void;
  saving: boolean;
  error: string | null;
}

type Step = 1 | 2 | 3;
const stepNames = ["The people", "The order", "The finishing touches"];
const quickChargeLabels = ["Tax", "Service"] as const;

export default function BillBuilder({ draft, onChange, onSubmit, saving, error }: BillBuilderProps) {
  const [step, setStep] = useState<Step>(1);
  const [highestStep, setHighestStep] = useState<Step>(1);
  const [stepError, setStepError] = useState<string | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receiptMessage, setReceiptMessage] = useState<string | null>(null);
  const namedPeople = draft.people.filter((person) => person.name.trim() !== "");

  function colorFor(key: string): string {
    const index = draft.people.findIndex((person) => person.key === key);
    return personColor(Math.max(0, index));
  }

  function renamePerson(key: string, name: string) {
    onChange({ ...draft, people: draft.people.map((person) => person.key === key ? { ...person, name } : person) });
  }
  function removePerson(key: string) {
    onChange({
      ...draft,
      people: draft.people.filter((person) => person.key !== key),
      payerKey: draft.payerKey === key ? "" : draft.payerKey,
      items: draft.items.map((item) => ({ ...item, personKeys: item.personKeys.filter((personKey) => personKey !== key) })),
    });
  }
  function updateItem(key: string, changes: Partial<DraftItem>) {
    onChange({ ...draft, items: draft.items.map((item) => item.key === key ? { ...item, ...changes } : item) });
  }
  function toggleItemPerson(item: DraftItem, personKey: string) {
    const personKeys = item.personKeys.includes(personKey)
      ? item.personKeys.filter((key) => key !== personKey)
      : [...item.personKeys, personKey];
    updateItem(item.key, { personKeys });
  }
  function updateCharge(key: string, changes: Partial<DraftCharge>) {
    onChange({ ...draft, charges: draft.charges.map((charge) => charge.key === key ? { ...charge, ...changes } : charge) });
  }
  function moveTo(next: Step) {
    setStep(next);
    setStepError(null);
    setReceiptMessage(null);
    setHighestStep((current) => Math.max(current, next) as Step);
  }
  function nextStep() {
    if (step === 1) {
      if (!draft.title.trim()) { setStepError("Give your bill a title to continue."); return; }
      if (!draft.date) { setStepError("Choose a date for your bill."); return; }
      if (namedPeople.length < 2) { setStepError("Add the names of at least two people."); return; }
      moveTo(2);
    } else if (step === 2) {
      const result = buildInput({ ...draft, charges: [] });
      if (!result.input) { setStepError(result.message); return; }
      moveTo(3);
    }
  }
  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (step === 3) onSubmit();
    else nextStep();
  }

  return (
    <section className="workspace-panel bill-builder" aria-labelledby="builder-title">
      <div className="bill-builder-heading">
        <h2 id="builder-title">{stepNames[step - 1]}</h2>
      </div>

      <nav className="bill-steps" aria-label="Bill creation steps">
        {([1, 2, 3] as const).map((number) => (
          <button key={number} type="button" className={`bill-step ${number === step ? "is-current" : ""} ${number < step ? "is-complete" : ""}`}
            onClick={() => moveTo(number)} disabled={number > highestStep} aria-current={number === step ? "step" : undefined}>
            <span className="bill-step-number">{number < step ? <UiIcon name="check" size={14} /> : `0${number}`}</span>
            <span>{number === 1 ? "People" : number === 2 ? "Items" : "Review"}</span>
          </button>
        ))}
      </nav>

      {step !== 3 && <div className="bill-receipt-entry">
        <p>Have the receipt? Start with a photo.</p>
        <button type="button" className="workspace-button workspace-button-outline" disabled={saving} onClick={() => setReceiptOpen(true)}>
          <UiIcon name="receipt" size={18} /> Upload receipt
        </button>
      </div>}
      {receiptMessage && <p className="bill-receipt-imported" role="status"><UiIcon name="check" size={17} />{receiptMessage}</p>}

      {receiptOpen && <Suspense fallback={<p role="status">Opening receipt scanner…</p>}>
        <BillReceiptDialog draft={draft} onClose={() => setReceiptOpen(false)} onImport={(updated, count) => {
          onChange(updated);
          setReceiptOpen(false);
          const readyForItems = updated.people.filter((person) => person.name.trim()).length >= 2 && !!updated.date;
          moveTo(readyForItems ? 2 : 1);
          setReceiptMessage(`${count} ${count === 1 ? "item added" : "items added"}. ${readyForItems ? "Choose who had each item below." : "Add your people, then choose who had each item."}`);
        }} />
      </Suspense>}

      <form onSubmit={handleSubmit} className="bill-wizard-form">
        {step === 1 && (
          <div className="bill-wizard-content">
            <div className="workspace-field-grid">
              <label>Bill name
                <input type="text" maxLength={100} autoFocus placeholder="e.g. Friday lunch" value={draft.title}
                  onChange={(event) => onChange({ ...draft, title: event.target.value })} />
              </label>
              <label>Date
                <input type="date" value={draft.date} onChange={(event) => onChange({ ...draft, date: event.target.value })} required />
              </label>
            </div>

            <div className="bill-section-heading">
              <h3>Who's joining?</h3>
              <span className="workspace-count">{namedPeople.length} people</span>
            </div>
            <div className="bill-people-list">
              {draft.people.map((person, index) => (
                <div key={person.key} className="bill-person-row">
                  <span className="bill-person-avatar" style={{ backgroundColor: colorFor(person.key) }}>{String(index + 1).padStart(2, "0")}</span>
                  <input type="text" maxLength={50} placeholder={`Person ${index + 1}`} aria-label={`Person ${index + 1} name`}
                    value={person.name} onChange={(event) => renamePerson(person.key, event.target.value)} />
                  {draft.people.length > 2 && <button type="button" className="workspace-icon-button" title="Remove person"
                    aria-label={`Remove person ${index + 1}`} onClick={() => removePerson(person.key)}><UiIcon name="close" size={16} /></button>}
                </div>
              ))}
            </div>
            <button type="button" className="workspace-button workspace-button-outline workspace-inline-add"
              disabled={draft.people.length >= MAX_PEOPLE} onClick={() => onChange({ ...draft, people: [...draft.people, newPerson()] })}>
              <UiIcon name="plus" /> Add another person
            </button>

            <div className="bill-payer-box">
              <span className="bill-small-icon"><UiIcon name="wallet" /></span>
              <label>Who paid for everyone?
                <select value={draft.payerKey} onChange={(event) => onChange({ ...draft, payerKey: event.target.value })}>
                  <option value="">No single payer / just calculate shares</option>
                  {namedPeople.map((person) => <option key={person.key} value={person.key}>{person.name.trim()}</option>)}
                </select>
              </label>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="bill-wizard-content">
            <div className="bill-section-heading">
              <div><h3>What was ordered?</h3><p>Pick the people who shared each item. We'll do the math.</p></div>
              <span className="workspace-count">{draft.items.length} {draft.items.length === 1 ? "item" : "items"}</span>
            </div>
            <div className="bill-item-list">
              {draft.items.map((item, index) => (
                <div key={item.key} className="bill-item-card">
                  <div className="bill-item-top"><span>ITEM {String(index + 1).padStart(2, "0")}</span>
                    {draft.items.length > 1 && <button type="button" className="workspace-icon-button" aria-label={`Remove item ${index + 1}`}
                      title="Remove item" onClick={() => onChange({ ...draft, items: draft.items.filter((candidate) => candidate.key !== item.key) })}>
                      <UiIcon name="trash" size={16} />
                    </button>}
                  </div>
                  <div className="bill-item-fields">
                    <label>Item name
                      <input type="text" maxLength={100} placeholder="e.g. Iced coffee" aria-label={`Item ${index + 1} name`}
                        value={item.name} onChange={(event) => updateItem(item.key, { name: event.target.value })} />
                    </label>
                    <label>Price (IDR)
                      <input type="number" min="0" step="1" inputMode="numeric" placeholder="0" aria-label={`Item ${index + 1} price`}
                        value={item.price} onChange={(event) => updateItem(item.key, { price: event.target.value })} />
                    </label>
                  </div>
                  <div className="bill-assign-header">
                    <span>Who had this?</span>
                    {namedPeople.length > 0 && <button type="button" className="workspace-text-button"
                      onClick={() => updateItem(item.key, { personKeys: namedPeople.map((person) => person.key) })}>Select everyone</button>}
                  </div>
                  <div className="bill-person-chips" role="group" aria-label={`Who had item ${index + 1}`}>
                    {namedPeople.map((person) => {
                      const selected = item.personKeys.includes(person.key);
                      return (
                        <label key={person.key} className={`bill-person-chip ${selected ? "is-selected" : ""}`}>
                          <input className="visually-hidden" type="checkbox" checked={selected} onChange={() => toggleItemPerson(item, person.key)} />
                          <span className="bill-chip-dot" style={{ backgroundColor: colorFor(person.key) }} />
                          {person.name.trim()}
                          {selected && <UiIcon name="check" size={13} />}
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <button type="button" className="workspace-button workspace-button-outline workspace-inline-add"
              disabled={draft.items.length >= MAX_ITEMS} onClick={() => onChange({
                ...draft, items: [...draft.items, newItem()],
              })}>
              <UiIcon name="plus" /> Add another item
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="bill-wizard-content">
            <div className="bill-review-banner">
              <span className="bill-review-icon"><UiIcon name="check" size={21} /></span>
              <div><h3>Almost there!</h3><p>Your split is calculated automatically. Check the live preview before saving.</p></div>
            </div>
            <div className="bill-review-facts">
              <div><span>People</span><strong>{namedPeople.length}</strong></div>
              <div><span>Items</span><strong>{draft.items.filter((item) => item.name.trim()).length}</strong></div>
              <div><span>Extra charges</span><strong>{draft.charges.length}</strong></div>
            </div>
            <div className="bill-extras-section">
              <div className="bill-section-heading">
                <h3>Extra fee</h3>
              </div>
              <div className="bill-extra-add-options" aria-label="Add an extra charge">
                {quickChargeLabels.filter((label) => !draft.charges.some((charge) => charge.label.trim().toLowerCase() === label.toLowerCase())).map((label) => (
                  <button key={label} type="button" className="bill-extra-add-option"
                    disabled={draft.charges.length >= MAX_CHARGES}
                    onClick={() => onChange({ ...draft, charges: [...draft.charges, { ...newCharge(), label }] })}>
                    <UiIcon name="plus" size={14} /> {label}
                  </button>
                ))}
                <button type="button" className="bill-extra-add-option"
                  disabled={draft.charges.length >= MAX_CHARGES}
                  onClick={() => onChange({ ...draft, charges: [...draft.charges, { ...newCharge(), label: "Other" }] })}>
                  <UiIcon name="plus" size={14} /> Other
                </button>
              </div>
              {draft.charges.length > 0 && (
                <div className="bill-extra-rows">
                  {draft.charges.map((charge, index) => (
                    <div key={charge.key} className="bill-extra-row">
                      <input className="bill-extra-label-input" type="text" maxLength={50}
                        aria-label={`Extra charge ${index + 1} name`} placeholder="Charge name"
                        value={charge.label} onChange={(event) => updateCharge(charge.key, { label: event.target.value })} />
                      <div className="bill-extra-amount">
                        <span aria-hidden="true">Rp</span>
                        <input type="number" min="1" step="1" inputMode="numeric" placeholder="0"
                          aria-label={`${charge.label || `Extra charge ${index + 1}`} amount in IDR`}
                          value={charge.amount} onChange={(event) => updateCharge(charge.key, { amount: event.target.value })} />
                      </div>
                      <select className="bill-extra-split" aria-label={`${charge.label || `Extra charge ${index + 1}`} split method`}
                        value={charge.mode} onChange={(event) => updateCharge(charge.key, { mode: event.target.value as ChargeSplitMode })}>
                        <option value="Equal">Split equally</option>
                        <option value="Proportional">By order</option>
                      </select>
                      <button type="button" className="bill-extra-remove" title="Remove charge"
                        aria-label={`Remove ${charge.label || `extra charge ${index + 1}`}`}
                        onClick={() => onChange({ ...draft, charges: draft.charges.filter((candidate) => candidate.key !== charge.key) })}>
                        <UiIcon name="close" size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {stepError && <p role="alert" className="workspace-alert error">{stepError}</p>}
        {error && <p role="alert" className="workspace-alert error">{error}</p>}
        <div className="bill-wizard-actions">
          {step > 1 ? <button type="button" className="workspace-button workspace-button-quiet" onClick={() => moveTo((step - 1) as Step)}>
            <UiIcon name="arrow-left" /> Back
          </button> : null}
          {step < 3 ? <button type="submit" className="workspace-button workspace-button-primary">Continue <UiIcon name="arrow-right" /></button>
            : <button type="submit" className="workspace-button workspace-button-primary" disabled={saving}>
              {saving ? "Saving..." : <><UiIcon name="check" /> Save split</>}
            </button>}
        </div>
      </form>
    </section>
  );
}
