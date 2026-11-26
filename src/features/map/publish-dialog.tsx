"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/modal";
import { Icon } from "@/components/icon";
import type { PublishForm } from "./publish-form";

// The calendar, location picker and validation code are needed only on publish.
export function PublishDialog(props: Parameters<typeof PublishForm>[0]) {
  const [Form, setForm] = useState<typeof PublishForm | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let disposed = false;
    setFailed(false);
    void import("./publish-form").then(module => {
      if (!disposed) setForm(() => module.PublishForm);
    }).catch(() => { if (!disposed) setFailed(true); });
    return () => { disposed = true; };
  }, [attempt]);
  if (Form) return <Form {...props} />;
  return <Modal titleId="publish-loading-title" className="publish-modal" onClose={props.onClose}>
    <button className="modal-close" type="button" onClick={props.onClose} aria-label="Cerrar publicación"><Icon name="close" /></button>
    <h2 id="publish-loading-title">Publicar evento</h2>
    <p role="status">{failed ? "No se pudo cargar el formulario. Vuelve a intentarlo." : "Preparando el formulario…"}</p>
    {failed && <button className="publish-primary" type="button" onClick={() => setAttempt(value => value + 1)}>Volver a intentar</button>}
  </Modal>;
}
