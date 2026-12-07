/**
 * Copyright (c) 2025, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

/** Based on WSO2 create-step-users.tsx, Apache-2.0. Single-user variant for application responsibility. */
import Autocomplete, { AutocompleteRenderInputParams } from "@oxygen-ui/react/Autocomplete";
import TextField from "@oxygen-ui/react/TextField";
import { AutoCompleteRenderOption } from "@wso2is/admin.roles.v2/components/edit-role/edit-role-common/auto-complete-render-option";
import { RoleConstants } from "@wso2is/admin.roles.v2/constants/role-constants";
import { RoleManagementUtils } from "@wso2is/admin.roles.v2/utils/role-management-utils";
import { useUsersList } from "@wso2is/admin.users.v1/api";
import { UserBasicInterface } from "@wso2is/admin.users.v1/models/user";
import debounce from "lodash-es/debounce";
import React, { FunctionComponent, HTMLAttributes, ReactElement, SyntheticEvent, useEffect, useMemo, useState } from "react";
import { PICUser } from "./application-pic-model";
interface Props {
    label: string;
    value: PICUser | null;
    onChange: (user: PICUser | null) => void;
    disabled?: boolean;
    excludeUserIds?: string[];
}
const ApplicationPICUserPicker: FunctionComponent<Props> = ({
    label,
    value,
    onChange,
    disabled,
    excludeUserIds = []
}: Props): ReactElement => {
    const [ query, setQuery ] = useState<string>("");
    const [ waiting, setWaiting ] = useState<boolean>(false);
    const search = useMemo(() => debounce((text: string): void => { setQuery(text.trim()); setWaiting(false); }, RoleConstants.DEBOUNCE_TIMEOUT), []);
    useEffect(() => (): void => search.cancel(), [search]);
    // Quote and escape the SCIM filter value instead of interpreting user input as filter syntax.
    const filter = query ? `userName co "${query.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"` : null;
    const { data, isLoading, error } = useUsersList(null, null, filter, null, null, null);
    const excludedSet: Set<string> = useMemo(
        () => new Set(excludeUserIds.filter((id: string): boolean => Boolean(id) && id !== value?.id)),
        [ excludeUserIds, value?.id ]
    );
    const options: UserBasicInterface[] = (Array.isArray(data?.Resources) ? data.Resources : []).filter(
        (user: UserBasicInterface): boolean => !excludedSet.has(user.id)
    );
    const selected: UserBasicInterface | null = value
        ? ({ id: value.id, userName: value.userName } as UserBasicInterface)
        : null;
    const mergedOptions: UserBasicInterface[] = selected && !options.some((user: UserBasicInterface) => user.id === selected.id)
        ? [ selected, ...options ]
        : options;

    return <Autocomplete
        options={ mergedOptions }
        value={ selected } disabled={ disabled } loading={ Boolean(isLoading) || waiting }
        filterOptions={ (users): UserBasicInterface[] => users }
        getOptionLabel={ (user): string => RoleManagementUtils.getUserUsername(user) || user.userName || user.id }
        isOptionEqualToValue={ (option, current): boolean => option.id === current.id }
        noOptionsText={ error ? "Daftar user gagal dimuat" : "User tidak ditemukan" }
        onInputChange={ (_event: SyntheticEvent, text: string, reason: string): void => {
            if (reason === "input") { setWaiting(true); search(text); }
            if (reason === "clear") { search.cancel(); setQuery(""); setWaiting(false); }
        } }
        onChange={ (_event: SyntheticEvent, user: UserBasicInterface | null): void => {
            search.cancel(); setQuery(""); setWaiting(false);
            onChange(user ? { id: user.id, userName: user.userName,
                displayName: RoleManagementUtils.getNameToDisplayOfUser(user) || RoleManagementUtils.getUserUsername(user) || user.userName } : null);
        } }
        renderInput={ (params: AutocompleteRenderInputParams): ReactElement => <TextField { ...params }
            required label={ label } placeholder="Ketik username untuk mencari dan menetapkan satu user"
            error={ Boolean(error) }
            helperText={ error ? "Gagal membaca user WSO2. Periksa permission baca user dan koneksi API." : "Satu posisi hanya dapat diisi satu user." } /> }
        renderOption={ (props: HTMLAttributes<HTMLLIElement>, option: UserBasicInterface, { selected: checked }): ReactElement =>
            <AutoCompleteRenderOption selected={ checked } subTitle={ RoleManagementUtils.getUserUsername(option) }
                displayName={ RoleManagementUtils.getNameToDisplayOfUser(option) }
                userstore={ RoleManagementUtils.getUserStore(option.userName) } renderOptionProps={ props }
                data-componentid={ `application-pic-user-option-${option.id}` } /> }
    />;
};
export default ApplicationPICUserPicker;
