import { Theme, styled } from "@mui/material/styles";
import Box from "@oxygen-ui/react/Box";
import Paper from "@oxygen-ui/react/Paper";
import TableCell from "@oxygen-ui/react/TableCell";
import TableContainer from "@oxygen-ui/react/TableContainer";
import { ComponentProps, ComponentType } from "react";

type MatrixContainerType = ComponentType<ComponentProps<typeof TableContainer> & { "data-componentid"?: string }>;
type MatrixCellType = ComponentType<ComponentProps<typeof TableCell>>;

export const Content: typeof Box = styled(Box)(({ theme }: { theme: Theme }) => ({
    display: "flex",
    flexDirection: "column",
    gap: theme.spacing(3),
    padding: theme.spacing(4)
}));

export const Row: typeof Box = styled(Box)(({ theme }: { theme: Theme }) => ({
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    gap: theme.spacing(2)
}));

export const Panel: typeof Paper = styled(Paper)(({ theme }: { theme: Theme }) => ({
    border: `1px solid ${theme.palette.divider}`,
    boxShadow: "none",
    padding: theme.spacing(3)
}));

export const Cards: typeof Box = styled(Box)(({ theme }: { theme: Theme }) => ({
    display: "grid",
    gap: theme.spacing(2),
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))"
}));

export const MatrixContainer: MatrixContainerType = styled(TableContainer)(({ theme }: { theme: Theme }) => ({
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadius,
    maxWidth: "100%",
    overflowX: "auto",
    position: "relative",
    width: "100%"
}));

export const StickyPositionHeadCell: MatrixCellType = styled(TableCell)(({ theme }: { theme: Theme }) => ({
    backgroundColor: theme.palette.background.paper,
    borderRight: `1px solid ${theme.palette.divider}`,
    boxShadow: "2px 0 6px -2px rgba(0, 0, 0, 0.08)",
    left: 0,
    minWidth: theme.spacing(26),
    position: "sticky",
    whiteSpace: "nowrap",
    zIndex: 3
}));

export const StickyPositionBodyCell: MatrixCellType = styled(TableCell)(({ theme }: { theme: Theme }) => ({
    backgroundColor: theme.palette.background.paper,
    borderRight: `1px solid ${theme.palette.divider}`,
    boxShadow: "2px 0 6px -2px rgba(0, 0, 0, 0.08)",
    left: 0,
    minWidth: theme.spacing(26),
    position: "sticky",
    whiteSpace: "nowrap",
    zIndex: 2
}));

export const RoleMatrixCell: MatrixCellType = styled(TableCell)(({ theme }: { theme: Theme }) => ({
    minWidth: theme.spacing(16),
    whiteSpace: "nowrap"
}));
