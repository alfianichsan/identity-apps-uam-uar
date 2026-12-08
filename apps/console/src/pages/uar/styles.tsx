import { Theme, styled } from "@mui/material/styles";
import Box from "@oxygen-ui/react/Box";
import Paper from "@oxygen-ui/react/Paper";

export const Content: typeof Box = styled(Box)(({ theme }: { theme: Theme }) => ({
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    gap: theme.spacing(3),
    maxWidth: "100%",
    minWidth: 0,
    padding: theme.spacing(4),
    width: "100%"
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
    boxSizing: "border-box",
    maxWidth: "100%",
    minWidth: 0,
    padding: theme.spacing(3),
    width: "100%"
}));
export const Cards: typeof Box = styled(Box)(({ theme }: { theme: Theme }) => ({
    display: "grid",
    gap: theme.spacing(2),
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))"
}));
