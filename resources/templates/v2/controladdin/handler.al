codeunit {{ID}} "{{HANDLER_NAME}}"
{
    // AL side of the bridge: validates everything from the browser. Add the business query in TryBuildResponse.
    Access = Internal;

    var
        InvalidContextErr: Label 'The request does not match the bridge contract.';
        NoTargetMsg: Label 'No record target is defined for this workspace yet.';

    [TryFunction]
    internal procedure TryBuildResponse(ContextJson: Text; var ResponseJson: Text)
    var
        Response: JsonObject;
        Columns: JsonArray;
        Rows: JsonArray;
        PageNo: Integer;
    begin
        PageNo := ReadContext(ContextJson);
        // No invented business data: the starter returns an empty, contract-conform result.
        // Implement the query here: filter with SetRange/SetFilter from the context, read only
        // the rows of this page (PageSize) and report the total of the same filter.
        Response.Add('version', 1);
        Response.Add('page', PageNo);
        Response.Add('pageSize', PageSize());
        Response.Add('total', Rows.Count());
        Response.Add('columns', Columns);
        Response.Add('rows', Rows);
        Response.WriteTo(ResponseJson);
    end;

    internal procedure OpenRecord(RecordId: Text; ContextJson: Text)
    begin
        ReadContext(ContextJson);
        if (RecordId = '') or (StrLen(RecordId) > 250) then
            Error(InvalidContextErr);
        // Open the matching BC page here, using the same filter context as the list.
        Message(NoTargetMsg);
    end;

    local procedure PageSize(): Integer
    begin
        exit(50);
    end;

    local procedure ReadContext(ContextJson: Text): Integer
    var
        Context: JsonObject;
        Filters: JsonObject;
        Token: JsonToken;
        PageNo: Integer;
    begin
        if StrLen(ContextJson) > 4000 then
            Error(InvalidContextErr);
        if not Context.ReadFrom(ContextJson) then
            Error(InvalidContextErr);
        if not Context.Get('version', Token) then
            Error(InvalidContextErr);
        if Token.AsValue().AsInteger() <> 1 then
            Error(InvalidContextErr);
        if not Context.Get('page', Token) then
            Error(InvalidContextErr);
        PageNo := Token.AsValue().AsInteger();
        if PageNo < 1 then
            Error(InvalidContextErr);
        if not Context.Get('filters', Token) then
            Error(InvalidContextErr);
        Filters := Token.AsObject();
        if Filters.Get('search', Token) then
            if StrLen(Token.AsValue().AsText()) > 100 then
                Error(InvalidContextErr);
        exit(PageNo);
    end;
}
