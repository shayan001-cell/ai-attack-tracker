"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { toActionError, type ActionState } from "@/lib/action-result";
import { getActor } from "@/lib/authz";
import { parseIncidentForm } from "@/lib/incident-input";
import {
  approveIncident,
  createIncident,
  editIncident,
  mergeIncident,
  rejectIncident,
  reopenIncident,
  startReview,
} from "@/lib/review";
import { loadSampleData } from "@/lib/sample-data";

// Each action reads the signed-in person on the server and hands them to a
// service function in src/lib/review.ts, which checks the role again.

function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

/** Go back to the incident page with a notice, so the confirmation survives the page refresh. */
function done(id: string, notice: string): never {
  redirect(`/review/${id}?done=${notice}`);
}

function refresh(id?: string) {
  revalidatePath("/review");
  if (id) revalidatePath(`/review/${id}`);
}

export async function createIncidentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  let id: string;
  try {
    const incident = await createIncident(await getActor(), parseIncidentForm(form));
    id = incident.id;
  } catch (error) {
    return toActionError(error);
  }
  refresh();
  done(id, "created");
}

export async function editIncidentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = field(form, "incidentId");
  try {
    await editIncident(await getActor(), id, parseIncidentForm(form), {
      reason: field(form, "reason"),
      publicNote: field(form, "publicNote"),
    });
    refresh(id);
  } catch (error) {
    return toActionError(error);
  }
  done(id, "saved");
}

export async function startReviewAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = field(form, "incidentId");
  try {
    await startReview(await getActor(), id);
    refresh(id);
  } catch (error) {
    return toActionError(error);
  }
  done(id, "started");
}

export async function approveAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = field(form, "incidentId");
  let published: boolean;
  try {
    const result = await approveIncident(await getActor(), id, {
      confirmed: form.getAll("confirmed").map(String),
      note: field(form, "note"),
    });
    published = result.published;
    refresh(id);
  } catch (error) {
    return toActionError(error);
  }
  done(id, published ? "verified" : "approved");
}

export async function rejectAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = field(form, "incidentId");
  try {
    await rejectIncident(await getActor(), id, field(form, "reason"));
    refresh(id);
  } catch (error) {
    return toActionError(error);
  }
  done(id, "rejected");
}

export async function mergeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = field(form, "incidentId");
  try {
    const result = await mergeIncident(await getActor(), id, field(form, "targetId"), field(form, "reason"));
    refresh(id);
    refresh(result.targetId);
  } catch (error) {
    return toActionError(error);
  }
  done(id, "merged");
}

export async function reopenAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = field(form, "incidentId");
  try {
    await reopenIncident(await getActor(), id, field(form, "reason"));
    refresh(id);
  } catch (error) {
    return toActionError(error);
  }
  done(id, "reopened");
}

export async function loadSampleAction(): Promise<ActionState> {
  try {
    const count = await loadSampleData(await getActor());
    refresh();
    return { ok: true, message: `Loaded ${count} sample incidents.` };
  } catch (error) {
    return toActionError(error);
  }
}
