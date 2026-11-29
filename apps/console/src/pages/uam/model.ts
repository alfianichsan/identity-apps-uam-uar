export interface Role {
    id: string;
    name: string;
}

export interface Position {
    id: string;
    name: string;
}

export interface Assignment {
    userId: string;
    roleId: string;
    positions: Position[];
}

export interface Application {
    id: string;
    name: string;
    owner: string;
    roles: Role[];
    assignments: Assignment[];
}

export interface MatrixRow {
    position: Position;
    counts: Map<string, number>;
}

export type Status = "Draft" | "Pending" | "Approved" | "Returned";

export interface ApprovalEvent {
    action: string;
    actor: string;
    at: string;
    from?: Status;
    to: Status;
    remarks?: string;
}

export interface UAMRequest {
    id: string;
    applicationId: string;
    name: string;
    roles: Role[];
    rows: MatrixRow[];
    status: Status;
    history?: ApprovalEvent[];
}

export const recordApprovalEvent = (request: UAMRequest, event: ApprovalEvent): UAMRequest => {
    if (request.status !== event.from) {
        return request;
    }

    return { ...request, history: [ ...(request.history ?? []), event ], status: event.to };
};

export const buildMatrix = ({ roles, assignments }: Application): MatrixRow[] => {
    const allowedRoles = new Set(roles.map((role) => role.id));
    const positions = new Map<string, { position: Position; usersByRole: Map<string, Set<string>> }>();

    for (const { userId, roleId, positions: userPositions } of assignments) {
        if (!allowedRoles.has(roleId)) {
            continue;
        }

        for (const position of userPositions) {
            let row = positions.get(position.id);
            if (!row) {
                row = { position, usersByRole: new Map() };
                positions.set(position.id, row);
            }

            const users = row.usersByRole.get(roleId) ?? new Set<string>();
            users.add(userId);
            row.usersByRole.set(roleId, users);
        }
    }

    return Array.from(positions.values(), ({ position, usersByRole }) => ({
        counts: new Map(Array.from(usersByRole, ([ roleId, users ]) => [ roleId, users.size ])),
        position
    })).sort((left, right) =>
        left.position.name.localeCompare(right.position.name) || left.position.id.localeCompare(right.position.id));
};

export const matrixCsv = (roles: Role[], rows: MatrixRow[]): string => {
    const values = [
        [ "Position ID", "Position", ...roles.map((role) => role.name) ],
        ...rows.map(({ position, counts }) => [
            position.id, position.name, ...roles.map(({ id }) => String(counts.get(id) ?? 0))
        ])
    ];

    return "\uFEFF" + values.map((row) => row.map((value) => {
        const sanitized = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;

        return '"' + sanitized.replace(/"/g, '""') + '"';
    }).join(",")).join("\r\n");
};

const analyst: Position = { id: "POS-101", name: "Finance Analyst" };
const supervisor: Position = { id: "POS-102", name: "Finance Supervisor" };
const support: Position = { id: "POS-201", name: "IT Support" };

export const applications: Application[] = [
    {
        assignments: [
            { positions: [ analyst ], roleId: "viewer", userId: "demo-01" },
            { positions: [ analyst ], roleId: "editor", userId: "demo-01" },
            { positions: [ analyst ], roleId: "viewer", userId: "demo-02" },
            { positions: [ supervisor ], roleId: "approver", userId: "demo-03" },
            { positions: [ supervisor ], roleId: "viewer", userId: "demo-03" }
        ],
        id: "finance",
        name: "Finance Portal",
        owner: "AO Finance Portal",
        roles: [
            { id: "viewer", name: "Viewer" },
            { id: "editor", name: "Editor" },
            { id: "approver", name: "Approver" }
        ]
    },
    {
        assignments: [
            { positions: [ support ], roleId: "agent", userId: "demo-04" }
        ],
        id: "service-desk",
        name: "Service Desk",
        owner: "AO Service Desk",
        roles: [
            { id: "agent", name: "Agent" },
            { id: "admin", name: "Administrator" }
        ]
    }
];

const finance = applications[0];
const submitExample: ApprovalEvent = {
    action: "Submit ke AO",
    actor: "Drafter UAM",
    at: "2026-11-25T02:00:00Z",
    from: "Draft",
    to: "Pending"
};

export const initialRequests: UAMRequest[] = [
    {
        applicationId: finance.id,
        id: "UAM-1",
        name: "Matriks akses Finance Portal",
        history: [
            submitExample,
            { action: "Approve", actor: finance.owner, at: "2026-11-25T04:15:00Z", from: "Pending", to: "Approved" }
        ],
        roles: finance.roles,
        rows: buildMatrix(finance),
        status: "Approved"
    },
    {
        applicationId: finance.id,
        id: "UAM-2",
        name: "Review matriks Finance Portal",
        history: [ { ...submitExample, at: "2026-11-26T03:00:00Z" } ],
        roles: finance.roles,
        rows: buildMatrix(finance),
        status: "Pending"
    }
];
