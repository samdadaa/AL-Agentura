permissionset {{ID}} "{{SET_NAME}}"
{
    Assignable = true;
    Caption = '{{SET_NAME}}';
    Permissions =
        page "{{PAGE_NAME}}" = X,
        codeunit "{{HANDLER_NAME}}" = X;
}
