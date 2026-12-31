type Listener = () => void;

const listeners = new Set<Listener>();

/** Prévient l'interface que la base locale a changé (mutation ou synchronisation). */
export function emitLocalChange(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeLocalChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
