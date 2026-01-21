$STORE_ID = "01KEPX4H744E7RA0WNQDS6DWA7"

Write-Host "Restoring Authorization Model for Store: $STORE_ID" -ForegroundColor Cyan

$authModel = @{
    schema_version = "1.1"
    type_definitions = @(
        @{ type = "user" },
        @{
            type = "resource"
            relations = @{
                viewer = @{ this = @{} }
                editor = @{ this = @{} }
                owner = @{ this = @{} }
                can_view = @{
                    union = @{
                        child = @(
                            @{ this = @{} },
                            @{ computedUserset = @{ relation = "viewer" } },
                            @{ computedUserset = @{ relation = "editor" } },
                            @{ computedUserset = @{ relation = "owner" } }
                        )
                    }
                }
                can_edit = @{
                    union = @{
                        child = @(
                            @{ this = @{} },
                            @{ computedUserset = @{ relation = "editor" } },
                            @{ computedUserset = @{ relation = "owner" } }
                        )
                    }
                }
                can_delete = @{
                    union = @{
                        child = @(
                            @{ this = @{} },
                            @{ computedUserset = @{ relation = "owner" } }
                        )
                    }
                }
                can_list = @{
                    union = @{
                        child = @(
                            @{ this = @{} },
                            @{ computedUserset = @{ relation = "viewer" } },
                            @{ computedUserset = @{ relation = "editor" } },
                            @{ computedUserset = @{ relation = "owner" } }
                        )
                    }
                }
            }
            metadata = @{
                relations = @{
                    viewer = @{ directly_related_user_types = @(@{ type = "user" }) }
                    editor = @{ directly_related_user_types = @(@{ type = "user" }) }
                    owner = @{ directly_related_user_types = @(@{ type = "user" }) }
                    can_view = @{ directly_related_user_types = @(@{ type = "user" }) }
                    can_edit = @{ directly_related_user_types = @(@{ type = "user" }) }
                    can_delete = @{ directly_related_user_types = @(@{ type = "user" }) }
                    can_list = @{ directly_related_user_types = @(@{ type = "user" }) }
                }
            }
        }
    )
} | ConvertTo-Json -Depth 10

try {
    $modelResult = Invoke-RestMethod -Uri "http://localhost:8080/stores/$STORE_ID/authorization-models" `
        -Method Post `
        -ContentType "application/json" `
        -Body $authModel `
        -ErrorAction Stop
    
    $MODEL_ID = $modelResult.authorization_model_id
    Write-Host "[OK] Authorization model created: $MODEL_ID" -ForegroundColor Green
} catch {
    Write-Host "[ERROR] Failed to create authorization model" -ForegroundColor Red
    Write-Host "Error: $_" -ForegroundColor Red
    exit 1
}

# Tharsan's permissions (Owner of all resource types)
$tharsanPerms = @{
    writes = @{
        tuple_keys = @(
            @{ user = "user:tharsan"; relation = "owner"; object = "resource:file_*" },
            @{ user = "user:tharsan"; relation = "owner"; object = "resource:appointment_*" },
            @{ user = "user:tharsan"; relation = "owner"; object = "resource:project_*" },
            @{ user = "user:tharsan"; relation = "owner"; object = "resource:expense_*" },
            @{ user = "user:tharsan"; relation = "owner"; object = "resource:task_*" },
            @{ user = "user:tharsan"; relation = "owner"; object = "resource:customer_*" }
        )
    }
} | ConvertTo-Json -Depth 5

try {
    Invoke-RestMethod -Uri "http://localhost:8080/stores/$STORE_ID/write" `
        -Method Post `
        -ContentType "application/json" `
        -Body $tharsanPerms `
        -ErrorAction Stop | Out-Null
    Write-Host "[OK] Tharsan permissions added" -ForegroundColor Green
} catch {
    Write-Host "[ERROR] Failed to add Tharsan permissions" -ForegroundColor Red
    Write-Host "Error: $_" -ForegroundColor Red
}

Write-Host "NEW_MODEL_ID=$MODEL_ID"
