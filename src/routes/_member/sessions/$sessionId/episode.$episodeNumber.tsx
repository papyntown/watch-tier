import {
    DndContext,
    DragOverlay,
    KeyboardSensor,
    PointerSensor,
    closestCorners,
    useDroppable,
    useSensor,
    useSensors,
    type DragEndEvent,
    type DragOverEvent,
    type DragStartEvent,
} from "@dnd-kit/core";
import {
    SortableContext,
    rectSortingStrategy,
    sortableKeyboardCoordinates,
    useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Metaballs } from "@paper-design/shaders-react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
    createTier,
    deleteTier,
    getTierListEditorData,
    reorderTiers,
    setTierContents,
    setTierListStatus,
    updateTier,
} from "../../../../server/tierlists/functions";
import {
    UNRANKED,
    useTierListEditorStore,
    type EditorCharacter,
    type EditorTier,
} from "../../../../stores/tierListEditor";

export const Route = createFileRoute(
    "/_member/sessions/$sessionId/episode/$episodeNumber",
)({
    loader: ({ params }) =>
        getTierListEditorData({
            data: {
                sessionId: Number(params.sessionId),
                episodeNumber: Number(params.episodeNumber),
            },
        }),
    component: TierListEditorPage,
});

const containerDroppableId = (key: string) => `container:${key}`;
const characterItemId = (characterId: number) => `character:${characterId}`;
const parseContainerKey = (id: string) => id.replace(/^container:/, "");
const parseCharacterId = (id: string) => Number(id.replace(/^character:/, ""));

function TierListEditorPage() {
    const data = Route.useLoaderData();
    const { sessionId, episodeNumber } = Route.useParams();
    const store = useTierListEditorStore();
    const dragSourceContainer = useRef<string | null>(null);
    const [activeCharacterId, setActiveCharacterId] = useState<number | null>(
        null,
    );
    const [statusSaving, setStatusSaving] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        store.init({
            tierListId: data.tierList.id,
            status: data.tierList.status,
            tiers: data.tiers,
            placements: data.placements,
            characters: data.characters,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data.tierList.id]);

    // ponytail: KeyboardSensor + sortableKeyboardCoordinates ne gere bien que
    // le reordonnancement au clavier a l'interieur d'un meme rang (Tab pour
    // choisir, Espace pour saisir, fleches pour deplacer) ; deplacer un perso
    // vers un AUTRE rang au clavier demanderait un coordinateGetter maison
    // (non fourni par dnd-kit pour le multi-container) — a ajouter si des
    // utilisateurs clavier/switch en ont besoin.
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        }),
    );

    function resolveContainer(overId: string) {
        if (overId.startsWith("container:")) return parseContainerKey(overId);
        if (overId.startsWith("character:"))
            return useTierListEditorStore
                .getState()
                .findContainer(parseCharacterId(overId));
        return undefined;
    }

    function handleDragStart(event: DragStartEvent) {
        const characterId = parseCharacterId(String(event.active.id));
        dragSourceContainer.current =
            useTierListEditorStore.getState().findContainer(characterId) ??
            null;
        setActiveCharacterId(characterId);
    }

    function handleDragOver(event: DragOverEvent) {
        const { active, over } = event;
        if (!over) return;

        const characterId = parseCharacterId(String(active.id));
        const state = useTierListEditorStore.getState();
        const fromContainer = state.findContainer(characterId);
        const toContainer = resolveContainer(String(over.id));
        if (!fromContainer || !toContainer || fromContainer === toContainer)
            return;

        const overItems = state.containers[toContainer];
        const overCharacterId = String(over.id).startsWith("character:")
            ? parseCharacterId(String(over.id))
            : undefined;
        const overIndex =
            overCharacterId !== undefined
                ? overItems.indexOf(overCharacterId)
                : overItems.length;

        state.moveCharacter(
            characterId,
            toContainer,
            overIndex === -1 ? overItems.length : overIndex,
        );
    }

    async function handleDragEnd(event: DragEndEvent) {
        const { active, over } = event;
        const characterId = parseCharacterId(String(active.id));
        const sourceContainer = dragSourceContainer.current;
        dragSourceContainer.current = null;
        setActiveCharacterId(null);
        if (!over || !sourceContainer) return;

        const state = useTierListEditorStore.getState();
        const currentContainer = state.findContainer(characterId);
        if (!currentContainer) return;

        if (String(over.id).startsWith("character:")) {
            const overCharacterId = parseCharacterId(String(over.id));
            if (overCharacterId !== characterId) {
                const items = state.containers[currentContainer];
                const fromIndex = items.indexOf(characterId);
                const toIndex = items.indexOf(overCharacterId);
                if (
                    fromIndex !== -1 &&
                    toIndex !== -1 &&
                    fromIndex !== toIndex
                ) {
                    state.moveCharacter(characterId, currentContainer, toIndex);
                }
            }
        }

        const finalState = useTierListEditorStore.getState();
        const finalContainer =
            finalState.findContainer(characterId) ?? currentContainer;
        const containersToPersist = new Set([sourceContainer, finalContainer]);

        try {
            for (const key of containersToPersist) {
                if (key === UNRANKED) continue;
                await setTierContents({
                    data: {
                        tierListId: finalState.tierListId,
                        tierId: Number(key),
                        characterIds: finalState.containers[key],
                    },
                });
            }
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Erreur de sauvegarde.",
            );
        }
    }

    async function handleAddTier(name: string, color: string) {
        const tier = await createTier({
            data: { tierListId: store.tierListId, name, color },
        });
        store.addTier(tier);
    }

    async function handleRenameTier(tierId: number, name: string) {
        store.renameTier(tierId, name);
        await updateTier({ data: { tierId, name } });
    }

    async function handleRecolorTier(tierId: number, color: string) {
        store.recolorTier(tierId, color);
        await updateTier({ data: { tierId, color } });
    }

    async function handleDeleteTier(tierId: number) {
        if (
            !window.confirm(
                'Supprimer ce rang ? Les personnages retourneront dans "Non classes".',
            )
        )
            return;
        store.removeTier(tierId);
        await deleteTier({ data: { tierId } });
    }

    async function handleMoveTierOrder(tierId: number, direction: -1 | 1) {
        const ids = store.tiers.map((t) => t.id);
        const index = ids.indexOf(tierId);
        const swapWith = index + direction;
        if (swapWith < 0 || swapWith >= ids.length) return;
        [ids[index], ids[swapWith]] = [ids[swapWith], ids[index]];
        store.reorderTiers(ids);
        await reorderTiers({
            data: { tierListId: store.tierListId, tierIds: ids },
        });
    }

    async function handleToggleStatus() {
        const nextStatus =
            store.status === "validated" ? "in_progress" : "validated";
        setStatusSaving(true);
        try {
            await setTierListStatus({
                data: { tierListId: store.tierListId, status: nextStatus },
            });
            store.setStatus(nextStatus);
        } finally {
            setStatusSaving(false);
        }
    }

    const episodeNum = Number(episodeNumber);
    const activeCharacter =
        activeCharacterId !== null
            ? store.charactersById[activeCharacterId]
            : undefined;

    return (
        <main>
            <DndContext
                sensors={sensors}
                collisionDetection={closestCorners}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDragEnd={handleDragEnd}
            >
                <div className="page-wrap px-4 pb-8 pt-14">
                    <section className="island-shell demo-panel mb-6">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <p className="island-kicker mb-2">
                                    {data.session.name}
                                </p>
                                <h1 className="demo-title text-2xl">
                                    Episode {episodeNum}
                                </h1>
                            </div>
                            <div className="flex items-center gap-2">
                                <Link
                                    to="/sessions/$sessionId/episode/$episodeNumber"
                                    params={{
                                        sessionId,
                                        episodeNumber: String(
                                            Math.max(1, episodeNum - 1),
                                        ),
                                    }}
                                    className="demo-button demo-button-secondary"
                                >
                                    Ep. precedent
                                </Link>
                                <Link
                                    to="/sessions/$sessionId/episode/$episodeNumber"
                                    params={{
                                        sessionId,
                                        episodeNumber: String(episodeNum + 1),
                                    }}
                                    className="demo-button demo-button-secondary"
                                >
                                    Ep. suivant
                                </Link>
                            </div>
                        </div>
                        <div className="mt-4 flex items-center gap-3">
                            <span className="demo-pill">
                                {store.status === "validated"
                                    ? "Validee"
                                    : "En cours"}
                            </span>
                            <button
                                onClick={handleToggleStatus}
                                disabled={statusSaving}
                                className="demo-button demo-button-secondary"
                            >
                                {store.status === "validated"
                                    ? "Repasser en cours"
                                    : "Valider ma tier list"}
                            </button>
                            <Link
                                to="/sessions/$sessionId/episode/$episodeNumber/compare"
                                params={{ sessionId, episodeNumber }}
                                className="demo-button demo-button-secondary"
                            >
                                Comparer avec les membres
                            </Link>
                        </div>
                        {error && (
                            <p className="demo-alert demo-alert-danger mt-3">
                                {error}
                            </p>
                        )}
                    </section>

                    <div className="flex flex-col gap-3">
                        {store.tiers.map((tier, index) => (
                            <TierRow
                                key={tier.id}
                                tier={tier}
                                characterIds={
                                    store.containers[String(tier.id)] ?? []
                                }
                                charactersById={store.charactersById}
                                isFirst={index === 0}
                                isLast={index === store.tiers.length - 1}
                                onRename={handleRenameTier}
                                onRecolor={handleRecolorTier}
                                onDelete={handleDeleteTier}
                                onMove={handleMoveTierOrder}
                            />
                        ))}
                    </div>

                    <DragOverlay>
                        {activeCharacter && (
                            <CharacterCardBody character={activeCharacter} />
                        )}
                    </DragOverlay>

                    <AddTierForm onAdd={handleAddTier} />
                </div>
                <UnrankedBucket
                    characterIds={store.containers[UNRANKED] ?? []}
                    charactersById={store.charactersById}
                />
            </DndContext>
        </main>
    );
}

function TierRow({
    tier,
    characterIds,
    charactersById,
    isFirst,
    isLast,
    onRename,
    onRecolor,
    onDelete,
    onMove,
}: {
    tier: EditorTier;
    characterIds: number[];
    charactersById: Record<number, EditorCharacter>;
    isFirst: boolean;
    isLast: boolean;
    onRename: (tierId: number, name: string) => void;
    onRecolor: (tierId: number, color: string) => void;
    onDelete: (tierId: number) => void;
    onMove: (tierId: number, direction: -1 | 1) => void;
}) {
    const { setNodeRef } = useDroppable({
        id: containerDroppableId(String(tier.id)),
    });
    console.log({ tier: tier.color });
    return (
        <section className="island-shell demo-panel">
            <div className="mb-3 flex flex-wrap items-center gap-2">
                <input
                    type="color"
                    defaultValue={tier.color}
                    onBlur={(e) => onRecolor(tier.id, e.target.value)}
                    className="h-9 w-9 cursor-pointer rounded border border-[var(--line)] bg-transparent"
                />
                <input
                    type="text"
                    defaultValue={tier.name}
                    onBlur={(e) => onRename(tier.id, e.target.value)}
                    className="demo-input demo-input-fit w-28 font-semibold"
                />
                <div className="ml-auto flex items-center gap-2">
                    <button
                        onClick={() => onMove(tier.id, -1)}
                        disabled={isFirst}
                        aria-label="Monter ce rang"
                        className="demo-button demo-button-secondary demo-input-fit min-h-11 min-w-11"
                    >
                        ↑
                    </button>
                    <button
                        onClick={() => onMove(tier.id, 1)}
                        disabled={isLast}
                        aria-label="Descendre ce rang"
                        className="demo-button demo-button-secondary demo-input-fit min-h-11 min-w-11"
                    >
                        ↓
                    </button>
                    <button
                        onClick={() => onDelete(tier.id)}
                        className="demo-button demo-button-danger demo-input-fit min-h-11"
                    >
                        Supprimer
                    </button>
                </div>
            </div>

            <SortableContext
                items={characterIds.map(characterItemId)}
                strategy={rectSortingStrategy}
            >
                <div
                    ref={setNodeRef}
                    className="flex min-h-20 flex-wrap gap-2 rounded border border-dashed border-[var(--line)] p-2"
                >
                    {characterIds.length === 0 && (
                        <p className="demo-muted text-xs">
                            Depose des personnages ici
                        </p>
                    )}
                    {characterIds.map((characterId) => (
                        <CharacterCard
                            key={characterId}
                            character={charactersById[characterId]}
                        />
                    ))}
                </div>
            </SortableContext>
        </section>
    );
}

function UnrankedBucket({
    characterIds,
    charactersById,
}: {
    characterIds: number[];
    charactersById: Record<number, EditorCharacter>;
}) {
    const { setNodeRef } = useDroppable({ id: containerDroppableId(UNRANKED) });

    return (
        <section className="island-shell demo-panel mt-4 fixed bottom-0  left-0 right-0">
            <p className="island-kicker mb-2">Non classes</p>

            <SortableContext
                items={characterIds.map(characterItemId)}
                strategy={rectSortingStrategy}
            >
                <div
                    ref={setNodeRef}
                    className="flex touch-pan-x overflow-x-scroll  gap-2 rounded border border-dashed border-[var(--line)] p-2 z-10 "
                >
                    <div className="absolute inset-0 -z-10">
                        <Metaballs
                            style={{ width: "100%", height: "100%" }}
                            colors={["#000000"]}
                            colorBack="#ffffff00"
                            count={18}
                            size={0.19}
                            speed={0.56}
                            scale={2.84}
                            offsetX={0.08}
                        />
                    </div>
                    {characterIds.length === 0 && (
                        <p className="demo-muted text-xs">
                            Tous les personnages debloques sont classes.
                        </p>
                    )}
                    {characterIds.map((characterId) => (
                        <CharacterCard
                            key={characterId}
                            character={charactersById[characterId]}
                        />
                    ))}
                </div>
            </SortableContext>
        </section>
    );
}

function CharacterCard({
    character,
}: {
    character: EditorCharacter | undefined;
}) {
    if (!character) return null;
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({
        id: characterItemId(character.id),
    });

    return (
        <div
            ref={setNodeRef}
            style={{
                transform: CSS.Transform.toString(transform),
                transition,
                opacity: isDragging ? 0.4 : 1,
            }}
            {...attributes}
            {...listeners}
            className="cursor-grab touch-none select-none active:cursor-grabbing"
        >
            <CharacterCardBody character={character} />
        </div>
    );
}

function CharacterCardBody({ character }: { character: EditorCharacter }) {
    return (
        <div className="flex w-20 flex-col items-center gap-1 rounded border border-[var(--line)] bg-[var(--surface)] p-1 text-center">
            {character.imageUrl && (
                <img
                    src={character.imageUrl}
                    alt=""
                    className="h-16 w-16 rounded object-cover"
                />
            )}
            <p className="line-clamp-2 text-xs">{character.name}</p>
        </div>
    );
}

function AddTierForm({
    onAdd,
}: {
    onAdd: (name: string, color: string) => Promise<void>;
}) {
    const [name, setName] = useState("");
    const [color, setColor] = useState("#8b5cf6");
    const [adding, setAdding] = useState(false);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setAdding(true);
        try {
            await onAdd(name, color);
            setName("");
        } finally {
            setAdding(false);
        }
    }

    return (
        <section className="island-shell demo-panel mt-4">
            <p className="island-kicker mb-2">Ajouter un rang</p>
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="h-9 w-9 cursor-pointer rounded border border-[var(--line)] bg-transparent"
                />
                <input
                    type="text"
                    required
                    maxLength={20}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nom du rang"
                    className="demo-input"
                />
                <button
                    type="submit"
                    disabled={adding}
                    className="demo-button demo-input-fit"
                >
                    {adding ? "Ajout..." : "Ajouter"}
                </button>
            </form>
        </section>
    );
}
