import type { FormEvent } from "react";

import {
  MAX_CHARGES,
  MAX_ITEMS,
  MAX_PEOPLE,
  newCharge,
  newItem,
  newPerson,
  type Draft,
  type DraftCharge,
  type DraftItem,
} from "../billDraft";
import { personColor } from "../personColors";
import type { ChargeSplitMode } from "../types";

interface BillBuilderProps {
  draft: Draft;

  onChange: (draft: Draft) => void;

  onSubmit: () => void;

  saving: boolean;

  error: string | null;
}

export default function BillBuilder({
  draft,
  onChange,
  onSubmit,
  saving,
  error,
}: BillBuilderProps) {
  // Only people with a name can be picked for an item or as the payer
  const namedPeople = draft.people.filter((person) => person.name.trim() !== "");

  function colorFor(key: string): string {
    const index = namedPeople.findIndex((person) => person.key === key);

    return index === -1 ? "#d6cbb5" : personColor(index);
  }

  function renamePerson(key: string, name: string) {
    onChange({
      ...draft,
      people: draft.people.map((person) =>
        person.key === key ? { ...person, name } : person,
      ),
    });
  }

  function removePerson(key: string) {
    onChange({
      ...draft,
      people: draft.people.filter((person) => person.key !== key),
      payerKey: draft.payerKey === key ? "" : draft.payerKey,
      items: draft.items.map((item) => ({
        ...item,
        personKeys: item.personKeys.filter((personKey) => personKey !== key),
      })),
    });
  }

  function updateItem(key: string, changes: Partial<DraftItem>) {
    onChange({
      ...draft,
      items: draft.items.map((item) => (item.key === key ? { ...item, ...changes } : item)),
    });
  }

  function toggleItemPerson(item: DraftItem, personKey: string) {
    const personKeys = item.personKeys.includes(personKey)
      ? item.personKeys.filter((key) => key !== personKey)
      : [...item.personKeys, personKey];

    updateItem(item.key, { personKeys });
  }

  function updateCharge(key: string, changes: Partial<DraftCharge>) {
    onChange({
      ...draft,
      charges: draft.charges.map((charge) =>
        charge.key === key ? { ...charge, ...changes } : charge,
      ),
    });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    onSubmit();
  }

  return (
    <section className="card">
      <h2>New split</h2>

      <form onSubmit={handleSubmit} className="form bill-form">
        <div className="bill-section">
          <label>
            Title
            <input
              type="text"
              maxLength={100}
              placeholder="Dinner at the warung"
              value={draft.title}
              onChange={(event) => onChange({ ...draft, title: event.target.value })}
            />
          </label>

          <label>
            Date
            <input
              type="date"
              value={draft.date}
              onChange={(event) => onChange({ ...draft, date: event.target.value })}
              required
            />
          </label>
        </div>

        <div className="bill-section">
          <h3 className="section-title">Who is splitting?</h3>

          {draft.people.map((person, index) => (
            <div key={person.key} className="field-pair">
              <span className="dot" style={{ backgroundColor: colorFor(person.key) }} />

              <input
                type="text"
                maxLength={50}
                placeholder={`Person ${index + 1}`}
                aria-label={`Person ${index + 1} name`}
                value={person.name}
                onChange={(event) => renamePerson(person.key, event.target.value)}
              />

              {draft.people.length > 2 && (
                <button
                  type="button"
                  className="link-button remove"
                  onClick={() => removePerson(person.key)}
                >
                  Remove
                </button>
              )}
            </div>
          ))}

          <button
            type="button"
            className="button-secondary"
            disabled={draft.people.length >= MAX_PEOPLE}
            onClick={() => onChange({ ...draft, people: [...draft.people, newPerson()] })}
          >
            Add person
          </button>

          <label>
            Who paid the bill?
            <select
              value={draft.payerKey}
              onChange={(event) => onChange({ ...draft, payerKey: event.target.value })}
            >
              <option value="">Nobody in particular</option>

              {namedPeople.map((person) => (
                <option key={person.key} value={person.key}>
                  {person.name.trim()}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="bill-section">
          <h3 className="section-title">What did everyone have?</h3>

          <p className="hint">Pick more than one person to share an item equally.</p>

          {draft.items.map((item, index) => (
            <div key={item.key} className="bill-block">
              <div className="field-pair">
                <input
                  type="text"
                  maxLength={100}
                  placeholder="Item"
                  aria-label={`Item ${index + 1} name`}
                  value={item.name}
                  onChange={(event) => updateItem(item.key, { name: event.target.value })}
                />

                <input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  className="money-input"
                  placeholder="Price"
                  aria-label={`Item ${index + 1} price`}
                  value={item.price}
                  onChange={(event) => updateItem(item.key, { price: event.target.value })}
                />
              </div>

              {namedPeople.length === 0 ? (
                <p className="hint">Add names above to choose who had this.</p>
              ) : (
                <div className="chips" role="group" aria-label={`Who had item ${index + 1}`}>
                  {namedPeople.map((person) => {
                    const selected = item.personKeys.includes(person.key);

                    return (
                      <label key={person.key} className={selected ? "chip chip-on" : "chip"}>
                        <input
                          type="checkbox"
                          className="visually-hidden"
                          checked={selected}
                          onChange={() => toggleItemPerson(item, person.key)}
                        />

                        <span className="dot" style={{ backgroundColor: colorFor(person.key) }} />

                        {person.name.trim()}
                      </label>
                    );
                  })}
                </div>
              )}

              {draft.items.length > 1 && (
                <button
                  type="button"
                  className="link-button remove block-remove"
                  onClick={() =>
                    onChange({
                      ...draft,
                      items: draft.items.filter((candidate) => candidate.key !== item.key),
                    })
                  }
                >
                  Remove item
                </button>
              )}
            </div>
          ))}

          <button
            type="button"
            className="button-secondary"
            disabled={draft.items.length >= MAX_ITEMS}
            onClick={() => onChange({ ...draft, items: [...draft.items, newItem()] })}
          >
            Add item
          </button>
        </div>

        <div className="bill-section">
          <h3 className="section-title">Tax and other charges</h3>

          <p className="hint">
            Shared between everyone. Equal means the same amount each; proportional follows
            what each person ordered.
          </p>

          {draft.charges.map((charge, index) => (
            <div key={charge.key} className="bill-block">
              <div className="field-pair">
                <input
                  type="text"
                  maxLength={50}
                  placeholder="Tax, service, tip..."
                  aria-label={`Charge ${index + 1} label`}
                  value={charge.label}
                  onChange={(event) => updateCharge(charge.key, { label: event.target.value })}
                />

                <input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  className="money-input"
                  placeholder="Amount"
                  aria-label={`Charge ${index + 1} amount`}
                  value={charge.amount}
                  onChange={(event) => updateCharge(charge.key, { amount: event.target.value })}
                />
              </div>

              <div className="field-pair">
                <select
                  aria-label={`Charge ${index + 1} split`}
                  value={charge.mode}
                  onChange={(event) =>
                    updateCharge(charge.key, { mode: event.target.value as ChargeSplitMode })
                  }
                >
                  <option value="Equal">Split equally</option>

                  <option value="Proportional">Split by what each ordered</option>
                </select>

                <button
                  type="button"
                  className="link-button remove"
                  onClick={() =>
                    onChange({
                      ...draft,
                      charges: draft.charges.filter((candidate) => candidate.key !== charge.key),
                    })
                  }
                >
                  Remove
                </button>
              </div>
            </div>
          ))}

          <button
            type="button"
            className="button-secondary"
            disabled={draft.charges.length >= MAX_CHARGES}
            onClick={() => onChange({ ...draft, charges: [...draft.charges, newCharge()] })}
          >
            Add charge
          </button>
        </div>

        {error && <p className="error">{error}</p>}

        <button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save bill"}
        </button>
      </form>
    </section>
  );
}
