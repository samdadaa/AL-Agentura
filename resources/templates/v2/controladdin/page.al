page {{ID}} "{{PAGE_NAME}}"
{
    PageType = Card;
    ApplicationArea = All;
    UsageCategory = Tasks;
    Caption = '{{CAPTION}}';
    Editable = false;

    layout
    {
        area(Content)
        {
            usercontrol(Workspace; "{{ADDIN_NAME}}")
            {
                ApplicationArea = All;

                trigger ControlReady()
                begin
                    // The control requests its data itself after the ready handshake.
                end;

                trigger RequestData(RequestId: Integer; ContextJson: Text)
                var
                    Handler: Codeunit "{{HANDLER_NAME}}";
                    ResponseJson: Text;
                begin
                    if Handler.TryBuildResponse(ContextJson, ResponseJson) then
                        CurrPage.Workspace.SetData(RequestId, ResponseJson)
                    else
                        CurrPage.Workspace.SetError(RequestId, GetLastErrorText());
                end;

                trigger OpenRecord(RecordId: Text; ContextJson: Text)
                var
                    Handler: Codeunit "{{HANDLER_NAME}}";
                begin
                    Handler.OpenRecord(RecordId, ContextJson);
                end;
            }
        }
    }
}
