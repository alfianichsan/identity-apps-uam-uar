import { Theme, styled } from "@mui/material/styles";
import Box from "@oxygen-ui/react/Box";
import Paper from "@oxygen-ui/react/Paper";
export const Content: typeof Box = styled(Box)(({ theme }: { theme: Theme }) => ({
    padding: theme.spacing(4), display: "flex", flexDirection: "column", gap: theme.spacing(3),
    [theme.breakpoints.down("sm")]: { padding: theme.spacing(2) }
}));
export const Row: typeof Box = styled(Box)(({ theme }: { theme: Theme }) => ({
    display: "flex", flexWrap: "wrap", alignItems: "center", gap: theme.spacing(2)
}));
export const Panel: typeof Paper = styled(Paper)(({ theme }: { theme: Theme }) => ({
    padding: theme.spacing(3), boxShadow: "none", border: `1px solid ${theme.palette.divider}`, minWidth: 0
}));
export const Cards: typeof Box = styled(Box)(({ theme }: { theme: Theme }) => ({
    display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: theme.spacing(2)
}));
export const Columns: typeof Box = styled(Box)(({ theme }: { theme: Theme }) => ({
    display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: theme.spacing(3),
    [theme.breakpoints.down("md")]: { gridTemplateColumns: "1fr" }
}));
