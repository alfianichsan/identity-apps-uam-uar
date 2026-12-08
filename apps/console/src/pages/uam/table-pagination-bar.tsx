import Pagination, { PaginationRenderItemParams } from "@mui/material/Pagination";
import PaginationItem from "@mui/material/PaginationItem";
import Box from "@oxygen-ui/react/Box";
import MenuItem from "@oxygen-ui/react/MenuItem";
import TextField from "@oxygen-ui/react/TextField";
import Typography from "@oxygen-ui/react/Typography";
import React, { ChangeEvent, FunctionComponent, ReactElement } from "react";
import { ROWS_PER_PAGE_OPTIONS, clampPage, formatPaginationRange } from "./model";

export interface TablePaginationBarPropsInterface {
    count: number;
    page: number;
    rowsPerPage: number;
    onPageChange: (nextPage: number) => void;
    onRowsPerPageChange: (nextRowsPerPage: number) => void;
    rowsPerPageOptions?: number[];
    "data-componentid"?: string;
}

const PreviousLabel: FunctionComponent = (): ReactElement => <span>Previous</span>;
const NextLabel: FunctionComponent = (): ReactElement => <span>Next</span>;

const TablePaginationBar: FunctionComponent<TablePaginationBarPropsInterface> = ({
    count,
    page,
    rowsPerPage,
    onPageChange,
    onRowsPerPageChange,
    rowsPerPageOptions = ROWS_PER_PAGE_OPTIONS,
    "data-componentid": componentId
}: TablePaginationBarPropsInterface): ReactElement => {
    const safePage: number = clampPage(page, count, rowsPerPage);
    const totalPages: number = Math.max(1, Math.ceil(count / Math.max(1, rowsPerPage)));
    const from: number = count === 0 ? 0 : safePage * rowsPerPage + 1;
    const to: number = count === 0 ? 0 : Math.min(count, (safePage + 1) * rowsPerPage);

    return (
        <Box
            data-componentid={ componentId }
            sx={ {
                alignItems: "center",
                borderTop: "1px solid",
                borderColor: "divider",
                display: "flex",
                flexWrap: "wrap",
                gap: 2,
                justifyContent: "space-between",
                mt: 1,
                pt: 1.5
            } }
        >
            <Box sx={ { alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1.5 } }>
                <Typography variant="body2" color="text.secondary" sx={ { fontSize: "0.8125rem" } }>
                    { formatPaginationRange({ count, from, to }) }
                </Typography>
                <Box sx={ { alignItems: "center", display: "inline-flex", gap: 0.75 } }>
                    <Typography variant="body2" color="text.secondary" sx={ { fontSize: "0.8125rem" } }>
                        Baris:
                    </Typography>
                    <TextField
                        select
                        size="small"
                        value={ rowsPerPage }
                        inputProps={ { "aria-label": "Baris per halaman" } }
                        sx={ {
                            "& .MuiInputBase-input": {
                                fontSize: "0.8125rem",
                                py: 0.5
                            },
                            minWidth: 68
                        } }
                        onChange={ (event: ChangeEvent<HTMLInputElement>): void => {
                            onRowsPerPageChange(Number(event.target.value));
                        } }
                    >
                        { rowsPerPageOptions.map(
                            (option: number): ReactElement => (
                                <MenuItem key={ option } value={ option } sx={ { fontSize: "0.8125rem" } }>
                                    { option }
                                </MenuItem>
                            )
                        ) }
                    </TextField>
                </Box>
            </Box>

            <Pagination
                count={ totalPages }
                page={ safePage + 1 }
                siblingCount={ 1 }
                boundaryCount={ 2 }
                variant="outlined"
                shape="rounded"
                size="small"
                color="primary"
                sx={ {
                    "& .MuiPaginationItem-ellipsis": {
                        cursor: "default",
                        pointerEvents: "none"
                    },
                    "& .MuiPaginationItem-previousNext": {
                        fontSize: "0.8125rem",
                        px: 1.25
                    },
                    "& .MuiPaginationItem-root": {
                        fontSize: "0.8125rem",
                        minWidth: 30
                    }
                } }
                renderItem={ (item: PaginationRenderItemParams): ReactElement => (
                    <PaginationItem
                        { ...item }
                        slots={ {
                            next: NextLabel,
                            previous: PreviousLabel
                        } }
                    />
                ) }
                onChange={ (_event: ChangeEvent<unknown>, nextPage: number): void => onPageChange(nextPage - 1) }
            />
        </Box>
    );
};

export default TablePaginationBar;
