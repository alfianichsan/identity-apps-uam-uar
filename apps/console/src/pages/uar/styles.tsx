import { Theme, styled } from "@mui/material/styles";
import Box from "@oxygen-ui/react/Box";
import Paper from "@oxygen-ui/react/Paper";

export const Content: typeof Box = styled(Box)(({ theme }: { theme: Theme }) => ({
    padding: theme.spacing(4), display: "flex", flexDirection: "column", gap: theme.spacing(3)
}));
export const Row: typeof Box = styled(Box)(({ theme }: { theme: Theme }) => ({
    display: "flex", alignItems: "center", flexWrap: "wrap", gap: theme.spacing(2)
}));
export const Panel: typeof Paper = styled(Paper)(({ theme }: { theme: Theme }) => ({
    padding: theme.spacing(3), border: `1px solid ${theme.palette.divider}`, boxShadow: "none"
}));
export const Cards: typeof Box = styled(Box)(({ theme }: { theme: Theme }) => ({
    display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: theme.spacing(2)
}));
